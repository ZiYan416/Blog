import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { render } from '../.cache/runtime/server/entry.mjs'
import { fixture } from '../tests/live-fixture.mjs'
import { renderMarkdown } from '../src/lib/markdown.ts'

const data = fixture()
data.config.settings.zh.greeting = '👋你好！这里是 Suzi Jay'
data.config.settings.zh.byline = '写些技术文章，也记下日常生活中的小事'
data.posts[0].cover = { src: '/moon.webp', thumbnail: '/_media/thumb/unavailable' }
const comparison = await renderMarkdown([
  '| 版本 | 振动 | 读取数据 | 测试结果 |',
  '| --- | --- | --- | --- |',
  '| A | 有 | 无 | 已验证 |',
].join('\n'), new Map(), async src => ({ src }))
data.posts[0].html += comparison.html
const { site, classic } = data.config
const types = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', png: 'image/png' }
const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : 'chrome' })
try {
  for (const mode of ['桌面', '手机', '手机无原生转场', '手机减少动态效果']) {
    const mobile = mode !== '桌面'
    const reduced = mode === '手机减少动态效果'
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: mobile, hasTouch: mobile, locale: 'zh-CN',
      reducedMotion: reduced ? 'reduce' : 'no-preference',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    const errors = []
    const events = []
    let noteRequests = 0
    const requestStarted = Promise.withResolvers()
    const release = Promise.withResolvers()
    await context.route('**/*', async route => {
      const request = route.request()
      const { pathname, origin } = new URL(request.url())
      if (origin === classic && pathname === '/api/reader/activity') {
        events.push(request.postDataJSON())
        return route.fulfill({ json: { total: 3, day: '2026-01-02' }, headers: { 'Access-Control-Allow-Origin': site } })
      }
      if (origin === classic && pathname === '/api/reader/guestbook') {
        return route.fulfill({ json: [], headers: { 'Access-Control-Allow-Origin': site } })
      }
      if (origin !== site) {
        errors.push('unexpected request ' + request.url())
        return route.abort()
      }
      if (pathname.startsWith('/search-index/')) return route.fulfill({ json: [[100001, '公开正文']] })
      if (pathname === '/_media/thumb/unavailable') return route.fulfill({ status: 503, body: '' })
      const ext = pathname.split('.').at(-1)
      if (Object.hasOwn(types, ext)) return route.fulfill({ body: await readFile('dist' + pathname), contentType: types[ext] })
      if (pathname === '/notes/' && ++noteRequests === 1) {
        requestStarted.resolve()
        await release.promise
      }
      const response = await render(pathname, data)
      return route.fulfill({ status: response.status, body: await response.text(), contentType: 'text/html; charset=utf-8' })
    })
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(fallback => {
      if (fallback) Object.defineProperty(document, 'startViewTransition', { value: undefined })
      localStorage.setItem('suzi:theme', 'night')
      window.loads = 0
      document.addEventListener('astro:page-load', () => { window.loads++ })
    }, mode === '手机无原生转场')
    await page.goto(site + '/post/')
    await page.waitForFunction(() => window.loads === 1)
    await expect(page.locator('.entry-cover')).toHaveCount(0)
    await page.evaluate(async () => {
      await document.fonts.ready
      const mast = document.querySelector('.mast')
      const brand = mast.querySelector('.brand')
      const left = brand.getBoundingClientRect().x
      const height = mast.getBoundingClientRect().height
      window.mastFailures = new Set()
      window.fadeStarts = 0
      document.addEventListener('animationstart', event => {
        if (event.target.id === 'main' && event.animationName === 'page-in') window.fadeStarts++
      })
      let started
      document.addEventListener('astro:before-preparation', () => { started = performance.now() })
      new MutationObserver(() => {
        if (mast.hasAttribute('data-loading')) window.moonDelay = performance.now() - started
      }).observe(mast, { attributeFilter: ['data-loading'] })
      const initialWidth = innerWidth
      const measureWidth = () => {
        const root = document.documentElement
        if (root.scrollWidth > root.clientWidth + 1 || innerWidth !== initialWidth) {
          window.mastFailures.add(location.pathname + ' overflow ' + root.scrollWidth + '/' + root.clientWidth)
        }
      }
      // Check before page scripts run. A wider layout can cancel a native transition
      // even when it only lasts until the first animation frame.
      document.addEventListener('astro:after-swap', measureWidth)
      const monitor = () => {
        const box = mast.getBoundingClientRect()
        if (!mast.isConnected || mast !== document.querySelector('.mast')) window.mastFailures.add('replaced')
        if (Math.abs(brand.getBoundingClientRect().x - left) > 0.5 || box.y !== 0 || box.height !== height) window.mastFailures.add('shift')
        if (document.documentElement.dataset.theme !== 'night') window.mastFailures.add('theme')
        measureWidth()
        window.mastFrame = requestAnimationFrame(monitor)
      }
      monitor()
    })
    let loads = 1
    async function swapped(path) {
      await page.waitForFunction(n => window.loads >= n, ++loads)
      await expect(page.locator('body')).toHaveAttribute('data-page', path)
      await expect(page.locator('#nav-toggle')).toHaveAttribute('aria-expanded', 'false')
      await expect(page.locator('.languages a[lang=en]')).toHaveJSProperty('pathname', '/en' + path)
    }
    async function clickNav(path) {
      if (mobile) await page.locator('#nav-toggle').click()
      await page.locator('#nav-links > a[href="' + path + '"]').click()
    }
    if (!mobile) await page.locator('#nav-links a[href="/notes/"]').hover()
    await clickNav('/notes/')
    await Promise.race([requestStarted.promise, page.waitForTimeout(5000).then(() => { throw Error('no reader request') })])
    await expect(page.locator('.mast')).toBeVisible()
    await expect(page.locator('body')).toHaveAttribute('data-page', '/post/')
    await expect(page.locator('#nav-toggle')).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('#nav-links a[data-pending]')).toHaveAttribute('href', '/notes/')
    await expect(page.locator('#main')).toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('.route-loader')).toBeVisible()
    assert(await page.evaluate(() => window.moonDelay >= 145), '快捷切换时不应闪现加载图案')
    const moving = await page.locator('.route-loader').evaluate(el => getComputedStyle(el.querySelector('.lune')).animationName)
    assert.equal(moving, reduced ? 'none' : 'sketch')
    assert.equal(noteRequests, 1, '不应同时预取和请求栏目')
    if (mode === '手机') {
      // Changing destination mid-request must not swap in the late first response.
      await clickNav('/friends/')
      await swapped('/friends/')
    }
    release.resolve()
    if (mode !== '手机') await swapped('/notes/')
    await expect(page.locator('.route-loader')).toBeHidden()
    await expect(page.locator('a[data-pending], #main[aria-busy]')).toHaveCount(0)
    if (!reduced) await page.waitForFunction(() => window.fadeStarts > 0)
    for (const path of ['/gallery/', '/friends/', '/guestbook/', '/post/']) {
      await clickNav(path)
      await swapped(path)
      await expect(page.locator('#nav-links > a[aria-current]')).toHaveAttribute('href', path)
      if (path === '/gallery/') {
        await page.locator('[data-image]').first().click()
        await expect(page.locator('#viewer')).toBeVisible()
        await page.keyboard.press('Escape')
      }
    }
    await page.locator('.entries a').first().click()
    await swapped('/post/100001')
    const structured = page.locator('head script[type="application/ld+json"]')
    await expect(structured).toHaveCount(1)
    assert.equal(JSON.parse(await structured.textContent())['@graph'][0].url, site + '/post/100001')
    await expect(page.locator('.story-cover')).toHaveCount(0)
    if (mobile) {
      const table = page.locator('#content .table-scroll')
      await expect(table).toHaveCount(1)
      assert(await table.evaluate(el => el.scrollWidth > el.clientWidth))
    }
    await expect(page.locator('#content .code-bar')).toHaveCount(1)
    await page.locator('#content a').first().click()
    await expect(page.locator('#outbound-notice')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.goBack()
    await swapped('/post/')
    await page.goForward()
    await swapped('/post/100001')
    await expect(page.locator('#content .code-bar')).toHaveCount(1)
    await page.keyboard.press('Control+k')
    await swapped('/search/')
    await expect(structured).toHaveCount(0)
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
    await page.locator('#q').fill('公开正文')
    await expect(page.locator('.entries li:visible')).toHaveCount(1)
    await page.goBack()
    await swapped('/post/100001')
    await page.locator('.mast .search-link').click()
    await swapped('/search/')
    const failures = await page.evaluate(() => {
      cancelAnimationFrame(window.mastFrame)
      return [...window.mastFailures]
    })
    assert.deepEqual(failures, [])
    if (reduced) assert.equal(await page.evaluate(() => window.fadeStarts), 0)
    assert.equal(noteRequests, 1)
    await expect.poll(() => events.filter(e => e.event === 'page').length).toBe(loads)
    assert.equal(events.filter(e => e.event === 'page' && e.source === 'direct').length, 1)
    await page.locator('#theme').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'day')
    await page.locator('.languages summary').click()
    await page.locator('.languages a[lang=en]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'day')
    await expect(page.locator('#q')).toBeVisible()
    await page.locator('.mast .brand').click()
    await expect(page).toHaveTitle('Suzi Jay’s Blog')
    await expect(structured).toHaveCount(1)
    assert.equal(JSON.parse(await structured.textContent())['@type'], 'WebSite')
    for (const [lang, title] of [['ja', 'Suzi Jayのブログ'], ['zh-CN', 'Suzi Jay的博客']]) {
      await page.locator('.languages summary').click()
      await page.locator('.languages a[lang="' + lang + '"]').click()
      await expect(page).toHaveTitle(title)
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title)
    }
    await expect(page.locator('.intro h1')).toHaveText(data.config.settings.zh.greeting)
    await expect(page.locator('.intro blockquote')).toHaveText(data.config.settings.zh.bio)
    if (mobile) {
      await page.reload()
      await page.evaluate(async () => {
        await document.fonts.ready
        await document.querySelector('.intro img').decode()
      })
      const assets = await page.evaluate(() => performance.getEntriesByType('resource').map(r => new URL(r.name).pathname))
      assert(assets.includes('/fonts/navigation.woff2') && !assets.includes('/fonts/reading.woff2'),
        '问候中的表情和标点不应触发正文字体下载')
      const layout = await page.locator('.intro').evaluate(el => {
        const art = el.querySelector('img').getBoundingClientRect()
        const quote = el.querySelector('blockquote').getBoundingClientRect()
        const fits = [...el.querySelectorAll('h1,.byline')].every(line => {
          const box = line.getBoundingClientRect()
          return box.height > parseFloat(getComputedStyle(line).lineHeight) * 1.5 &&
            box.right <= art.left && line.scrollWidth <= line.clientWidth + 1
        })
        return { fits, share: art.width / el.clientWidth, below: quote.y >= art.bottom, width: quote.width / el.clientWidth }
      })
      assert(layout.fits && layout.share > 1 / 3, '长问候和短句应换行，保留右侧插画的尺寸')
      assert(layout.below && layout.width > .98, '手机引文应独占插画下方一行')
    }
    assert.deepEqual(errors, [])
    console.log(mode, loads, '次页面呈现，顶栏未替换、位移或变色，首页排版、三语标题、宽表、历史导航、搜索、图集、外链与计数通过')
    await context.close()
  }
} finally {
  await browser.close()
}
