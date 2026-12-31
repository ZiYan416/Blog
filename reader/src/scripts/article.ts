import { onPage } from './page'

onPage(signal => {
  if (!document.querySelector('#content')) return
  const content = document.querySelector<HTMLElement>('#content')!
  const progress = document.querySelector<HTMLElement>('.progress')!
  const toc = document.querySelector<HTMLDetailsElement>('#toc')
  const wide = matchMedia('(min-width:1080px)')
  const navigation = toc?.querySelector('nav')
  const sections = Array.from(navigation?.querySelectorAll('a') ?? [], link => ({
    link, heading: document.getElementById(decodeURIComponent(link.hash.slice(1)))!,
    chapter: link.closest<HTMLElement>('.toc-chapter')!,
  }))
  const toggles = Array.from(navigation?.querySelectorAll('button') ?? [])
  let current: typeof sections[number] | undefined

  function expand(button: HTMLButtonElement, open: boolean) {
    button.setAttribute('aria-expanded', String(open))
    document.getElementById(button.getAttribute('aria-controls')!)!.hidden = !open
  }

  for (const button of toggles) {
    button.addEventListener('click', () => expand(button, button.getAttribute('aria-expanded') !== 'true'))
  }

  function sync() {
    const bounds = content.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (innerHeight - bounds.top) / bounds.height))
    progress.style.transform = 'scaleX(' + ratio + ')'

    if (!navigation || !sections.length) return
    const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 6
    const atEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1
    const section = atEnd
      ? sections.at(-1)!
      : sections.findLast(({ heading }) => heading.getBoundingClientRect().top <= top) ?? sections[0]
    if (current === section) return
    if (wide.matches && current?.chapter !== section.chapter) {
      for (const button of toggles) expand(button, section.chapter.contains(button))
    }
    current?.link.removeAttribute('aria-current')
    current = section
    current.link.setAttribute('aria-current', 'location')
    if (!wide.matches) return
    const area = navigation.getBoundingClientRect()
    const link = current.link.getBoundingClientRect()
    if (link.top < area.top) navigation.scrollTop += link.top - area.top
    if (link.bottom > area.bottom) navigation.scrollTop += link.bottom - area.bottom
  }

  if (toc) {
    const layout = () => {
      toc.open = wide.matches
      toc.toggleAttribute('data-pinned', wide.matches)
      for (const button of toggles) {
        button.hidden = !wide.matches
        if (!wide.matches) expand(button, true)
      }
      current?.link.removeAttribute('aria-current')
      current = undefined
      sync()
    }
    layout()
    wide.addEventListener('change', layout, { signal })
    navigation?.addEventListener('click', event => {
      if (!wide.matches && event.target instanceof Element && event.target.closest('a')) toc.open = false
    })
  } else sync()
  addEventListener('scroll', sync, {passive:true, signal})
  addEventListener('resize', sync, { signal })
  document.fonts.ready.then(() => { if (!signal.aborted) sync() })

  for (const table of content.querySelectorAll('table')) {
    const box = document.createElement('div')
    box.className = 'table-scroll'
    box.tabIndex = 0
    table.replaceWith(box)
    box.append(table)
  }

  for (const pre of content.querySelectorAll('pre')) {
    const code = pre.querySelector('code')
    if (!code) continue
    const bar = document.createElement('div')
    bar.className = 'code-bar'
    const lang = [...code.classList].find(x => x.startsWith('language-'))?.slice(9)
    bar.textContent = lang || content.dataset.code!
    const copy = document.createElement('button')
    copy.textContent = content.dataset.copy!
    copy.type = 'button'
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent || '')
        copy.textContent = content.dataset.copied!
      } catch {
        const selection = window.getSelection()
        selection?.selectAllChildren(code)
        copy.textContent = content.dataset.select!
      }
      setTimeout(() => {copy.textContent=content.dataset.copy!}, 1800)
    })
    bar.append(copy)
    pre.before(bar)
  }

  const box = document.querySelector<HTMLDialogElement>('.lightbox')!
  const zoom = document.querySelector<HTMLImageElement>('#zoom')!
  function showImage(src: string, alt: string) {
    zoom.src = src
    zoom.alt = alt
    box.showModal()
  }
  box.addEventListener('click', e => {if (e.target === box || e.target === zoom) box.close()})
  const cover = document.querySelector<HTMLAnchorElement>('.story-cover')
  if (cover) {
    cover.setAttribute('aria-haspopup', 'dialog')
    cover.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      showImage(cover.href, cover.title)
    })
  }
  for (const image of content.querySelectorAll('img')) {
    if (image.closest('a')) continue
    const open = () => showImage(image.currentSrc || image.src, image.alt)
    image.tabIndex = 0
    image.setAttribute('role', 'button')
    image.setAttribute('aria-label', content.dataset.zoom + ' ' + image.alt)
    image.addEventListener('click', open)
    image.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        open()
      }
    })
  }
})
