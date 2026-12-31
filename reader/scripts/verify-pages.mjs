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
const rules = await readFile('dist/robots.txt','utf8')
assert.match(rules, /^Sitemap: https?:\/\/[^/]+\/sitemap\.xml$/m)
const [general, training] = rules.split('\n\n')
assert.match(general, /User-agent: \*\nAllow: \//)
for (const path of ['/admin', '/dashboard', '/api/', '/auth/']) assert(general.includes('Disallow: ' + path))
for (const bot of ['GPTBot','ClaudeBot','Applebot-Extended']) assert(training.includes('User-agent: ' + bot + '\n'))
assert.match(training, /Disallow: \/$/)
assert(!/OAI-SearchBot|ChatGPT-User|Googlebot|Claude-SearchBot/i.test(training))

const excluded = doc => doc.querySelector('meta[name="robots"]').content.includes('noindex')
const canonical = doc => doc.querySelector('link[rel="canonical"]')?.href
const schema = doc => {
  const scripts = doc.head.querySelectorAll('script[type="application/ld+json"]')
  assert.equal(scripts.length, 1, doc.title)
  return JSON.parse(scripts[0].textContent)
}
async function siteMap() {
  const xml = await (await render('/sitemap.xml', data)).text()
  const doc = new JSDOM(xml, { contentType: 'application/xml' }).window.document
  const rows = [...doc.querySelectorAll('url')].map(row => {
    const link = new URL(row.querySelector('loc').textContent)
    assert.equal(link.origin, data.config.site)
    return [link.pathname, row.querySelector('lastmod')?.textContent]
  })
  assert.equal(new Set(rows.map(([path]) => path)).size, rows.length)
  return new Map(rows)
}

async function check(path, expected = 200) {
  const response = await render(path, data)
  assert.equal(response.status, expected, path)
  const source = await response.text()
  const doc = new JSDOM(source).window.document
  assert(doc.querySelector('.mast[data-astro-transition-persist]'), path)
  assert(doc.querySelector('main#main'), path)
  assert(doc.querySelector('meta[name="astro-view-transitions-enabled"]'), path)
  assert(doc.querySelector('meta[name="description"]').content.trim(), path)
  if (expected === 404) {
    assert(excluded(doc) && !canonical(doc), path)
    assert(!doc.querySelector('script[type="application/ld+json"]'))
  }
  for (const el of doc.querySelectorAll('link[rel="stylesheet"], script[src]')) {
    const url = el.getAttribute('href') || el.getAttribute('src')
    if (url.startsWith('/_astro/')) assert((await stat('dist' + url)).size, url)
  }
  return doc
}

const titles = { '': 'Suzi Jay的博客', '/en': 'Suzi Jay’s Blog', '/ja': 'Suzi Jayのブログ' }
const indexed = await siteMap()
for (const [locale, title] of Object.entries(titles)) {
  for (const path of ['/', '/post/', '/tag/', '/tag/dev', '/search/']) {
    const doc = await check(locale + path)
    assert.equal(excluded(doc), path === '/search/', locale + path)
    assert.equal(indexed.has(locale + path), !excluded(doc))
    if (path === '/') {
      assert.equal(schema(doc)['@type'], 'WebSite')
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
  assert.equal(canonical(article), data.config.site + '/post/100002')
  assert.equal(excluded(article), Boolean(locale))
  assert.equal(indexed.has(locale + '/post/100002'), !locale)
  if (!locale) {
    const [story, trail] = schema(article)['@graph']
    assert.equal(story.url, canonical(article))
    assert.equal(trail.itemListElement[1].item, data.config.site + '/archive/')
  }
  assert.equal(article.title, '一篇旧文 · ' + title)
  assert(article.querySelector('#content').textContent.includes('旧文正文'))
  assert.equal(article.querySelector('.story .back').getAttribute('href'), locale + '/archive/')
  const redirect = await render(locale + '/post/older', data)
  assert.equal(redirect.status, 302)
  assert.equal(redirect.headers.get('location'), locale + '/post/100002')
  for (const path of ['/notes/', '/gallery/', '/friends/', '/guestbook/']) {
    const doc = await check(locale + path)
    assert.equal(excluded(doc), path === '/guestbook/')
    assert.equal(indexed.has(locale + path), !excluded(doc))
  }
  for (const path of ['/missing', '/post/100003', '/post/100001/extra', '/tag/older', '/tag/dev/extra']) await check(locale + path, 404)
}
assert(!indexed.has('/tag/older'))
const [zh, en, ja] = await Promise.all(['', '/en', '/ja'].map(locale => check(locale + '/post/100001')))
assert(zh.querySelector('#content').textContent.includes('公开正文'))
assert(en.querySelector('#content').textContent.includes('Content in English'))
assert(ja.querySelector('#content').textContent.includes('公开正文'))
assert.equal(canonical(ja), canonical(zh))
assert(excluded(ja) && !ja.querySelector('script[type="application/ld+json"],link[hreflang]'))
assert(!indexed.has('/ja/post/100001'))
for (const doc of [zh, en]) {
  const [story, trail] = schema(doc)['@graph']
  assert.equal(story['@type'], 'BlogPosting')
  assert.equal(story.headline, doc.querySelector('.story h1').textContent)
  assert.equal(story.inLanguage, doc.documentElement.lang)
  assert.equal(story.description, doc.querySelector('meta[name="description"]').content)
  assert.equal(story.author.name, doc.querySelector('a[rel="author"]').textContent)
  assert.equal(story.author.url, doc.querySelector('a[rel="author"]').getAttribute('href'))
  assert.equal(story.datePublished, doc.querySelector('.meta time').dateTime)
  assert.equal(story.dateModified, indexed.get(new URL(canonical(doc)).pathname))
  assert.equal(story.mainEntityOfPage, canonical(doc))
  assert.equal(trail['@type'], 'BreadcrumbList')
  assert.equal(trail.itemListElement.at(-1).item, canonical(doc))
  assert.deepEqual([...doc.querySelectorAll('link[hreflang]')].map(link => [link.hreflang,link.href]),
    [['zh-CN',canonical(zh)],['en',canonical(en)],['x-default',canonical(zh)]])
}
assert.equal(schema(en)['@graph'][0].translationOfWork['@id'], schema(zh)['@graph'][0]['@id'])
data.posts[0].excerpt = '改稿 </script><script id="bad">1</script> & “引号”'
data.posts[0].cover = { src:'/moon.webp', thumbnail:'/moon.webp' }
const edited = await check('/post/100001')
assert(!edited.querySelector('script#bad'))
assert.equal(schema(edited)['@graph'][0].description, data.posts[0].excerpt)
assert.equal(schema(edited)['@graph'][0].image, data.config.site + '/moon.webp')
data.posts[0].archived = true
data.sections.notes = []
const archived = await siteMap()
assert(archived.has('/post/100001') && archived.has('/en/post/100001'))
for (const path of ['/notes/', '/post/', '/tag/', '/en/post/', '/ja/tag/']) {
  assert(excluded(await check(path)) && !archived.has(path), path)
}
assert(!archived.has('/tag/dev'))
for (const path of ['/', '/post/', '/ja/', '/en/post/']) {
  const doc = await check(path)
  assert(doc.querySelector('main .empty a[href$="/archive/"]'))
  assert.equal(doc.querySelectorAll('.entries li').length, 0)
}
data.posts.pop()
await check('/post/100002', 404)
assert(!(await siteMap()).has('/post/100002'))
data.config.settings.zh.greeting = '发布后的问候'
assert.equal((await check('/')).querySelector('h1').textContent, '发布后的问候')
console.log('通过 · 三语标题与摘要、规范网址、结构化数据、站点地图、抓取规则、归档、撤下及 404。')
