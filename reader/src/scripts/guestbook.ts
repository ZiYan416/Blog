import type { GuestbookDraft, PublicMessage } from '../../../src/features/sections/guestbook'

import { onPage } from './page'

onPage(signal => {
  const book = document.querySelector<HTMLElement>('#book')
  if (book) init(book, signal)
})

function init(book: HTMLElement, signal: AbortSignal) {
  const labels = book.dataset
  const origin = labels.endpoint
  const endpoint = origin + '/api/reader/guestbook' + (labels.post ? '?post=' + labels.post : '')
  const form = book.querySelector<HTMLFormElement>('.compose')!
  const message = form.querySelector('textarea')!
  const application = form.querySelector('fieldset')!
  const modes = form.querySelectorAll<HTMLButtonElement>('[data-mode]')
  const replying = form.querySelector<HTMLElement>('.replying')!
  const site = application.querySelector<HTMLInputElement>('[name=site]')!
  const website = application.querySelector<HTMLInputElement>('[name=url]')!
  const description = application.querySelector<HTMLInputElement>('[name=description]')!
  const state = book.querySelector<HTMLElement>('#message-state')!
  const receipt = book.querySelector<HTMLElement>('#receipt')!
  const retry = book.querySelector<HTMLButtonElement>('.retry')!
  const thread = book.querySelector<HTMLElement>('#thread')!
  const dialog = book.querySelector('dialog')!
  let parentId: string | null = null
  let draft: GuestbookDraft | undefined
  let timer: number
  let frame: HTMLIFrameElement | undefined
  form.hidden = false
  function mode(friend: boolean) {
    parentId = null
    replying.hidden = true
    for (const item of modes) item.setAttribute('aria-pressed', String((item.dataset.mode === 'friend') === friend))
    message.hidden = message.disabled = friend
    application.hidden = application.disabled = !friend
    const filters = friend ? '?intent=friend' : ''
    if (location.search !== filters) history.replaceState(history.state,'',location.pathname + filters)
    document.querySelectorAll<HTMLAnchorElement>('.languages a').forEach(link => link.search = filters)
  }
  if (!labels.post) mode(new URLSearchParams(location.search).get('intent') === 'friend')
  modes.forEach(button => button.addEventListener('click', () => mode(button.dataset.mode === 'friend')))
  replying.querySelector('button')!.addEventListener('click', () => mode(false))
  for (const field of [site, website, description, message]) {
    field.addEventListener('input', () => field.setCustomValidity(''))
  }
  function display(item: PublicMessage, depth = 0): HTMLElement {
    const article = document.createElement('article')
    article.id = 'message-' + item.id
    const header = document.createElement('header')
    const name = item.name || labels.visitor!
    const time = document.createElement('time')
    time.dateTime = item.date
    time.textContent = new Intl.DateTimeFormat('sv-SE', { timeZone:'Asia/Shanghai' }).format(new Date(item.date)).replaceAll('-','.')
    header.append(name, time)
    const body = document.createElement('p')
    body.textContent = item.content
    article.append(header,body)
    if (depth < 3) {
      const reply = document.createElement('button')
      reply.textContent = labels.reply!
      reply.addEventListener('click', () => {
        mode(false)
        parentId = item.id
        replying.querySelector('span')!.textContent = labels.reply + ' · ' + name
        replying.hidden = false
        form.scrollIntoView({ block:'start' })
        message.focus({ preventScroll:true })
      })
      article.append(reply)
    }
    for (const child of item.replies) article.append(display(child, depth + 1))
    return article
  }
  async function loadMessages() {
    retry.hidden = true
    state.textContent = labels.loading!
    try {
      const res = await fetch(endpoint, {
        credentials:'omit', signal:AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const data: PublicMessage[] = await res.json()
      thread.replaceChildren(...data.map(item => display(item)))
      state.textContent = data.length ? '' : labels.empty!
    } catch (error) {
      if (signal.aborted) return
      console.error('读取留言失败', error)
      state.textContent = labels.error!
      retry.hidden = false
    }
  }
  if (origin) {
    void loadMessages()
    retry.addEventListener('click', loadMessages)
  }
  const notice = dialog.querySelector<HTMLElement>('.frame p')
  const reload = dialog.querySelector<HTMLButtonElement>('.frame button')
  function clear() {
    window.clearTimeout(timer)
    frame?.remove()
    frame = undefined
  }
  signal.addEventListener('abort', clear, { once: true })
  function openFrame() {
    if (!origin || !notice || !reload) return
    clear()
    notice.textContent = labels.loading!
    reload.hidden = true
    frame = document.createElement('iframe')
    frame.title = dialog.querySelector('h2')!.textContent!
    frame.src = origin + '/interact/guestbook?lang=' + labels.locale + '&theme=' + document.documentElement.dataset.theme
    frame.hidden = true
    notice.parentElement!.append(frame)
    timer = window.setTimeout(() => {
      notice.textContent = labels.slow!
      reload.hidden = false
    }, 7000)
  }
  reload?.addEventListener('click', openFrame)
  window.addEventListener('message', event => {
    if (!origin || !draft || !frame || !notice || !reload || event.origin !== origin ||
        event.source !== frame.contentWindow || !dialog.open) return
    if (event.data?.type === 'guestbook:ready') {
      window.clearTimeout(timer)
      notice.textContent = ''
      reload.hidden = true
      frame.hidden = false
      frame.contentWindow!.postMessage(draft, origin)
    }
    if (event.data?.type === 'guestbook:resize' && Number.isFinite(event.data.height)) {
      frame.style.height = Math.max(100, Math.min(620, event.data.height)) + 'px'
    }
    if (event.data?.type === 'guestbook:sent' && typeof event.data.approved === 'boolean') {
      receipt.textContent = event.data.approved ? labels.sent! : labels.pending!
      const activeFields = application.disabled ? [message] : [site,website,description]
      for (const field of activeFields) field.value = ''
      mode(false)
      dialog.close()
      if (event.data.approved) void loadMessages()
    }
  }, { signal })
  form.addEventListener('submit', event => {
    event.preventDefault()
    const friend = !application.disabled
    const fields = friend ? [site,website,description] : [message]
    for (const field of fields) {
      field.value = field.value.trim()
      if (!field.reportValidity()) return
    }
    if (friend) {
      const url = URL.parse(website.value)
      if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) {
        website.setCustomValidity(labels.invalid!)
        website.reportValidity()
        return
      }
    }
    const content = friend ? ['[友链申请]',site.value,website.value,description.value].join('\n') : message.value
    draft = { type:'guestbook:draft', content, parentId }
    dialog.showModal()
    if (origin && !labels.local) openFrame()
    else dialog.querySelector('blockquote')!.textContent = content
  })
  const send = dialog.querySelector<HTMLButtonElement>('[data-local-send]')
  send?.addEventListener('click', async () => {
    if (!draft || !labels.local) return
    const status = dialog.querySelector<HTMLElement>('[role=status]')!
    send.disabled = true
    status.textContent = labels.loading!
    try {
      const res = await fetch(endpoint, {
        method: 'POST', credentials: 'include', signal: AbortSignal.timeout(15000), body: JSON.stringify(draft),
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      receipt.textContent = labels.pending!
      for (const field of application.disabled ? [message] : [site, website, description]) field.value = ''
      mode(false)
      status.textContent = ''
      dialog.close()
    } catch (error) {
      console.error('发送留言失败', error)
      status.textContent = labels.failure!
    } finally {
      send.disabled = false
    }
  })
  dialog.querySelector('.close')!.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close() })
  dialog.addEventListener('close', () => {
    clear()
    draft = undefined
  })
}
