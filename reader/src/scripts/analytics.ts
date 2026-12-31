import type { ActivityResult, ReaderEvent } from '../../../src/features/analytics/events'

function source() {
  if (!document.referrer) return 'direct'
  const url = new URL(document.referrer)
  if (url.origin === location.origin) return 'internal'
  const host = url.hostname
  if (/(^|\.)github\.com$/.test(host)) return 'github'
  if (/(^|\.)(baidu\.com|bing\.com|google\.(com(\.hk)?|co\.jp|cn)|sogou\.com|duckduckgo\.com|so\.com|yahoo\.co\.jp)$/.test(host)) return 'search'
  if (/(^|\.)(weixin\.qq\.com|weibo\.com|bilibili\.com|x\.com|twitter\.com|zhihu\.com|reddit\.com|xiaohongshu\.com)$/.test(host)) return 'social'
  return 'other'
}

async function send(event: ReaderEvent): Promise<ActivityResult | undefined> {
  const endpoint = document.body.dataset.activity
  if (!endpoint) return
  try {
    const result = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      keepalive: true, body: JSON.stringify(event),
    })
    if (!result.ok) throw new Error('HTTP ' + result.status)
    return await result.json()
  } catch (error) {
    console.warn('阅读统计未送达', error)
  }
}

export function recordSearch(empty: boolean) {
  if (document.visibilityState === 'visible') void send({ event: 'search', page: '/search/', empty })
}

export function trackPage(signal: AbortSignal, internal: boolean) {
  const page = document.body.dataset.page
  if (!page || !document.body.dataset.activity) return
  const language = document.documentElement.lang
  const device = matchMedia('(max-width: 600px)').matches ? 'phone'
    : matchMedia('(max-width: 1024px) and (pointer: coarse)').matches ? 'tablet' : 'desktop'
  const pageEvent = {
    event: 'page', page, source: internal ? 'internal' : source(), device,
    language: language === 'en' || language === 'ja' ? language : 'zh',
  } as const
  const counter = document.querySelector<HTMLElement>('[data-views]')
  const end = document.querySelector<HTMLElement>('[data-reading-end]')
  const key = 'reader:read:' + page
  function lastRead() {
    try {
      return counter ? sessionStorage.getItem(key) : null
    } catch {
      // Still count the page if session storage is unavailable, never assume another read.
      return 'disabled'
    }
  }
  let stage = lastRead()
  let sent = false
  let inFlight = false
  let visible = false
  let endReached = false
  let timer: number | undefined
  function remember(value: string | null) {
    stage = value
    try {
      if (value === null) sessionStorage.removeItem(key)
      else sessionStorage.setItem(key, value)
    } catch { /* This document still retains the marker. */ }
  }
  function finish() {
    if (signal.aborted || !stage || stage === 'pending' || stage === 'done' || stage === 'disabled' || !endReached || document.hidden) return
    const day = stage
    remember('done')
    void send({ event: 'finish', page: page!, day })
  }
  async function report(read: boolean) {
    const request: ReaderEvent = sent ? { event: 'read', page: page! } : { ...pageEvent, read }
    sent = true
    if (read) {
      inFlight = true
      // The keepalive request may arrive after a reload or a language change.
      remember('pending')
    }
    const result = await send(request)
    if (!result) {
      if (read && lastRead() === 'pending') remember(null)
      return
    }
    if ((read || (!inFlight && stage === 'pending')) && lastRead() !== 'done') {
      remember(result.day)
      finish()
    }
    // A slower initial page response must not replace a newer reading total.
    if (counter && result.total !== null && (read || !inFlight)) {
      counter.querySelector('[data-total]')!.textContent = result.total.toLocaleString(language)
      counter.hidden = false
    }
  }
  function visibility() {
    window.clearTimeout(timer)
    if (document.visibilityState !== 'visible') {
      if (visible && !sent) void report(false)
      return
    }
    visible = true
    // Count a short visit as a page view only. Normal article opens use one combined request.
    if (counter && !stage && !inFlight) timer = window.setTimeout(() => void report(true), 1000)
    else if (!sent) void report(false)
    finish()
  }
  if (end && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      endReached = entries.some(entry => entry.isIntersecting)
      if (endReached) finish()
    })
    observer.observe(end)
    signal.addEventListener('abort', () => observer.disconnect(), { once:true })
  }
  visibility()
  document.addEventListener('visibilitychange', visibility, { signal })
  function leave() {
    window.clearTimeout(timer)
    if (visible && !sent) void report(false)
  }
  window.addEventListener('pagehide', leave, { signal })
  signal.addEventListener('abort', leave, { once:true })
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return
    sent = false
    visible = false
    stage = lastRead()
    visibility()
  }, { signal })
  function projectClick(event: MouseEvent) {
    if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return
    const project = (event.currentTarget as HTMLElement).dataset.project
    if (project === 'home' || project === 'images' || project === 'status') void send({ event: 'project', page: page!, project })
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-project]')) {
    link.addEventListener('click', projectClick, { signal })
    link.addEventListener('auxclick', projectClick, { signal })
  }
}
