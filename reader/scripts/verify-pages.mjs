import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { render } from '../.cache/runtime/server/entry.mjs'
import { fixture } from '../tests/live-fixture.mjs'

const data = fixture()
const files = await readdir('dist', { recursive: true })
assert(!files.some(path => path.endsWith('.html') || /(?:^|[/\\])(?:media|search-.+\.json|\.cache)(?:[/\\]|$)/.test(path)))
for (const path of ['/blog-mark.svg','/blog-touch.png','/link-icons/github.com.png', ...data.config.fonts]) {
  assert((await stat('dist' + path)).size, '未打包 ' + path)
}
const worker = await readFile('dist/_worker.js', 'utf8')
assert(!worker.includes('BUILD_ORIGINS'))
assert(!/SUPABASE|DEPLOY_HOOK|SERVICE_ROLE|process\.env/.test(worker))
assert((await readFile('dist/robots.txt','utf8')).includes('/sitemap.xml'))

async function check(path, expected = 200) {
  const response = await render(path, data)
  assert.equal(response.status, expected, path)
  const source = await response.text()
  const doc = new JSDOM(source).window.document
  assert(doc.querySelector('.mast[data-astro-transition-persist]'), path)
  assert(doc.querySelector('main#main'), path)
  assert(doc.querySelector('meta[name="astro-view-transitions-enabled"]'), path)
  for (const el of doc.querySelectorAll('link[rel="stylesheet"], script[src]')) {
    const url = el.getAttribute('href') || el.getAttribute('src')
    if (url.startsWith('/_astro/')) assert((await stat('dist' + url)).size, url)
  }
  return doc
}

const titles = { '': 'Suzi Jay的博客', '/en': 'Suzi Jay’s Blog', '/ja': 'Suzi Jayのブログ' }
for (const [locale, title] of Object.entries(titles)) {
  for (const path of ['/', '/post/', '/tag/', '/tag/dev', '/search/']) {
    const doc = await check(locale + path)
    if (path === '/') {
      assert.equal(doc.title, title)
      assert.equal(doc.querySelector('meta[property="og:title"]').content, title)
      assert.equal(doc.querySelector('meta[property="og:site_name"]').content, title)
      const manifestPath = doc.querySelector('link[rel="manifest"]').getAttribute('href')
      const manifest = JSON.parse(await readFile('dist' + manifestPath, 'utf8'))
      assert.equal(manifest.lang, doc.documentElement.lang)
      assert.equal(manifest.name, title)
      const quote = doc.querySelector('.intro blockquote')
      assert.equal(quote.textContent, data.config.settings[locale.slice(1) || 'zh'].bio)
      assert.equal(quote.querySelector('a').href, 'https://github.com/ZiYan416')
    }
    assert(!doc.querySelector('[data-id="100002"]'))
    assert(!doc.querySelector('a[href$="/tag/older"]'))
  }
  const history = await check(locale + '/archive/')
  assert(history.querySelector('[data-id="100002"]'))
  assert(!history.querySelector('[data-id="100001"]'))
  const article = await check(locale + '/post/100002')
  assert.equal(article.title, '一篇旧文 · ' + title)
  assert(article.querySelector('#content').textContent.includes('旧文正文'))
  assert.equal(article.querySelector('.story .back').getAttribute('href'), locale + '/archive/')
  const redirect = await render(locale + '/post/older', data)
  assert.equal(redirect.status, 302)
  assert.equal(redirect.headers.get('location'), locale + '/post/100002')
  for (const path of ['/notes/', '/gallery/', '/friends/', '/guestbook/']) await check(locale + path)
  for (const path of ['/missing', '/post/100003', '/post/100001/extra', '/tag/older', '/tag/dev/extra']) await check(locale + path, 404)
}
const sitemap = await (await render('/sitemap.xml', data)).text()
assert(sitemap.includes('/post/100002') && !sitemap.includes('/tag/older'))
const [zh, en, ja] = await Promise.all(['', '/en', '/ja'].map(locale => check(locale + '/post/100001')))
assert(zh.querySelector('#content').textContent.includes('公开正文'))
assert(en.querySelector('#content').textContent.includes('Content in English'))
assert(ja.querySelector('#content').textContent.includes('公开正文'))
data.posts[0].archived = true
for (const path of ['/', '/post/', '/ja/', '/en/post/']) {
  const doc = await check(path)
  assert(doc.querySelector('main .empty a[href$="/archive/"]'))
  assert.equal(doc.querySelectorAll('.entries li').length, 0)
}
data.posts.pop()
await check('/post/100002', 404)
data.config.settings.zh.greeting = '发布后的问候'
assert.equal((await check('/')).querySelector('h1').textContent, '发布后的问候')
console.log('通过 · 生产资源、三语导航、栏目、文章更新、历史归档、原链接、撤下及 404。')
