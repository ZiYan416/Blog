import { onPage } from './page'

onPage(() => {
  if (!document.querySelector('#outbound-notice')) return
  const notice = document.querySelector<HTMLDialogElement>('#outbound-notice')!
  const host = notice.querySelector<HTMLElement>('[data-host]')!
  const proceed = notice.querySelector<HTMLAnchorElement>('[data-continue]')!

  function confirmExternal(event: MouseEvent) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    if (event.type === 'auxclick' && event.button !== 1) return
    const link = event.target.closest<HTMLAnchorElement>('a[href]')
    if (!link || !['http:', 'https:'].includes(link.protocol) || link.origin === location.origin) return

    event.preventDefault()
    host.textContent = link.host
    proceed.href = link.href
    // Middle clicks and touch taps do not always focus the link before the dialog opens.
    link.focus({ preventScroll: true })
    notice.showModal()
  }

  if (typeof notice.showModal === 'function') {
    const content = document.querySelector<HTMLElement>('#content')!
    content.addEventListener('click', confirmExternal)
    content.addEventListener('auxclick', confirmExternal)
    notice.querySelector('[data-cancel]')!.addEventListener('click', () => notice.close())
    notice.addEventListener('click', event => {
      if (event.target === notice) notice.close()
    })
    proceed.addEventListener('click', () => notice.close())
    proceed.addEventListener('auxclick', event => {
      if (event.button === 1) notice.close()
    })
  }
})
