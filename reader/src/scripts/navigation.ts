import { navigate } from 'astro:transitions/client'
import { trackPage } from './analytics'
import { onPage } from './page'

let internal = false

// Keep the current page usable until the router has its replacement. A second
// click aborts the old load synchronously, before the next one takes ownership.
document.addEventListener('astro:before-preparation', event => {
  const load = event.loader
  event.loader = async () => {
    const mast = document.querySelector<HTMLElement>('.mast')!
    const main = document.getElementById('main')!
    const link = event.sourceElement?.closest('a')
    link?.setAttribute('data-pending', '')
    main.setAttribute('aria-busy', 'true')
    const timer = window.setTimeout(() => mast.setAttribute('data-loading', ''), 150)
    function clear() {
      window.clearTimeout(timer)
      mast.removeAttribute('data-loading')
      link?.removeAttribute('data-pending')
      main.removeAttribute('aria-busy')
    }
    event.signal.addEventListener('abort', clear, { once: true })
    try {
      await load()
    } finally {
      event.signal.removeEventListener('abort', clear)
      if (!event.signal.aborted) clear()
    }
  }
})

document.addEventListener('astro:before-swap', event => {
  const next = event.newDocument
  const root = document.documentElement
  next.documentElement.dataset.theme = root.dataset.theme
  next.documentElement.dataset.js = 'true'
  next.getElementById('main')?.setAttribute('data-enter', '')
  internal = true
  // The mast survives a same-language visit. Update current state, translated
  // destinations and edited project links without replacing the controls.
  if (root.lang !== next.documentElement.lang) return
  const incoming = next.querySelectorAll<HTMLAnchorElement>('.mast a')
  document.querySelectorAll<HTMLAnchorElement>('.mast a').forEach((link, index) => {
    const fresh = incoming[index]
    if (!fresh) return
    for (const key of ['aria-current', 'href']) {
      const value = fresh.getAttribute(key)
      if (value === null) link.removeAttribute(key)
      else if (value !== link.getAttribute(key)) link.setAttribute(key, value)
    }
  })
})

onPage(signal => {
  trackPage(signal, internal)
  // An unavailable thumbnail should leave the same layout as a post without a cover.
  for (const image of document.querySelectorAll<HTMLImageElement>('.entry-cover, .story-cover img')) {
    const hide = () => (image.closest('.story-cover') ?? image).remove()
    if (image.complete && !image.naturalWidth) hide()
    else if (!image.complete) image.addEventListener('error', hide, { once: true, signal })
  }
  const root = document.documentElement
  const button = document.querySelector<HTMLButtonElement>('#theme')!
  const toggle = document.querySelector<HTMLButtonElement>('#nav-toggle')!
  const nav = toggle.closest('nav')!
  const groups = nav.querySelectorAll('details')
  const links = document.getElementById('nav-links')!
  function closeMenus() {
    groups.forEach(group => { group.open = false })
    toggle.setAttribute('aria-expanded','false')
  }
  signal.addEventListener('abort', closeMenus, { once: true })
  document.addEventListener('astro:before-preparation', closeMenus, { signal })
  toggle.addEventListener('click', () => {
    const expand = toggle.getAttribute('aria-expanded') !== 'true'
    closeMenus()
    toggle.setAttribute('aria-expanded', String(expand))
    if (expand) links.querySelector('a')?.focus()
  }, { signal })
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const active = event.target.closest('.mast details')
    groups.forEach(group => { if (group !== active) group.open = false })
    if (!links.contains(event.target) && !toggle.contains(event.target)) toggle.setAttribute('aria-expanded','false')
  }, { signal })
  nav.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !nav.contains(event.relatedTarget)) closeMenus()
  }, { signal })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      const opened = nav.querySelector('details[open]')
      if (opened) {
        opened.removeAttribute('open')
        opened.querySelector('summary')?.focus()
      } else if (toggle.getAttribute('aria-expanded') === 'true') {
        closeMenus()
        toggle.focus()
      }
      return
    }
    if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
    if (document.querySelector('dialog[open]')) return
    event.preventDefault()
    const search = document.querySelector<HTMLInputElement>('#q')
    if (search) search.focus()
    else void navigate(nav.querySelector<HTMLAnchorElement>('.search-link')!.href)
  }, { signal })
  button.addEventListener('click', () => {
    const update = () => {
      const value = root.dataset.theme === 'night' ? 'day' : 'night'
      root.dataset.theme = value
      try { localStorage.setItem('suzi:theme', value) } catch { /* Still applies to this visit. */ }
    }
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
    const { left, top, width, height } = button.getBoundingClientRect()
    root.style.setProperty('--toggle-x', left + width / 2 + 'px')
    root.style.setProperty('--toggle-y', top + height / 2 + 'px')
    root.dataset.switching = 'true'
    void document.startViewTransition(update).finished.finally(() => { delete root.dataset.switching })
  }, { signal })
}, 'astro:after-swap')
