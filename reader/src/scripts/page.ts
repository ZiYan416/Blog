// Modules run once. Start as soon as the HTML is parsed, without waiting for
// images on the first visit, then attach once per swapped document body.
export function onPage(start: (signal: AbortSignal) => void) {
  let active: AbortController | undefined
  function mount() {
    if (active && !active.signal.aborted) return
    const controller = new AbortController()
    active = controller
    document.addEventListener('astro:before-swap', () => controller.abort(), { once: true })
    start(controller.signal)
  }
  mount()
  document.addEventListener('astro:page-load', mount)
}
