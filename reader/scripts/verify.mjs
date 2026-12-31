import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { JSDOM } from 'jsdom'

const posts = JSON.parse(await readFile('.cache/posts.json', 'utf8'))
const translations = JSON.parse(await readFile('.cache/translations.json', 'utf8'))
const { site, classic, views, search, searches, fonts, enabled, preview, settings, studio } = JSON.parse(await readFile('.cache/site.json', 'utf8'))
const sections = JSON.parse(await readFile('.cache/sections.json', 'utf8'))
const output = preview ? '.cache/demo' : '.cache/export'
assert.equal(studio, '', '常规静态站不能连接本机演示管理台')
assert.equal(await readFile(output + '/_routes.json', 'utf8'), await readFile('public/_routes.json', 'utf8'),
  '阅读站未正确打包管理台路由')
const workerSource = await readFile(output + '/_worker.js', 'utf8')
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(workerSource).toString('base64'))
const assetsOnly = { ASSETS: { fetch: async () => new Response('static', { status: 404 }) } }
const guarded = await worker.fetch(new Request(site + '/dashboard', { method: 'POST' }), assetsOnly)
assert.equal(guarded.status, 403, '无运行时域名绑定时，后台请求也应经过管理台路由')
assert.equal((await worker.fetch(new Request('https://preview.invalid/dashboard'), assetsOnly)).status, 404,
  '预览地址不能转发到正式管理台')
assert(workerSource.includes(JSON.stringify({ site, classic })), '管理台与静态站的源地址不一致')
if (preview) assert(!enabled && ['localhost','127.0.0.1'].includes(new URL(site).hostname), '禁止发布栏目样例')
const locales = [
  { lang: 'zh-CN', prefix: '', published: posts, index: search },
  { lang: 'en', prefix: '/en', published: translations.en, index: searches.en },
  { lang: 'ja', prefix: '/ja', published: translations.ja, index: searches.ja },
]
const { window } = new JSDOM()
const parser = new window.DOMParser()
const docs = await readFile(output + '/sitemap.xml', 'utf8')
const sitemap = parser.parseFromString(docs, 'application/xml')
assert(!sitemap.querySelector('parsererror'), '站点地图 XML 无效')
const locations = [...sitemap.querySelectorAll('url > loc')].map(node => node.textContent)
const expected = []
const tags = new Set(posts.filter(post => !post.archived).flatMap(post => post.tags.map(tag => tag.slug)))
const images = new Set()
const icons = new Set()
const blogTitles = { 'zh-CN': 'Suzi Jay的博客', en: 'Suzi Jay’s Blog', ja: 'Suzi Jayのブログ' }
let imageCount = 0

function verifyAnalytics(doc, path) {
  if (doc.querySelector('meta[http-equiv="refresh" i]')) {
    assert(!doc.querySelector('[data-activity], [data-views]'), path + ' 跳转页不能重复计数')
    return
  }
  const page = path.replace(/^\/(en|ja)(?=\/)/, '')
  assert.equal(doc.body.dataset.page, page, path + ' 统计路径应归并语言版本')
  assert.equal(doc.body.dataset.activity, views ? classic + '/api/reader/activity' : undefined, path + ' 统计开关不匹配')
  const article = views && /^\/post\/\d+$/.test(page)
  assert.equal(Boolean(doc.querySelector('[data-views]')), article, path + ' 阅读数应仅出现在开启统计的文章')
  assert.equal(Boolean(doc.querySelector('[data-reading-end]')), article, path + ' 文末标记不匹配')
  if (article) {
    assert(doc.querySelector('[data-views][hidden] [data-total]'), path + ' 收到统计前须隐藏阅读数')
  }
}

async function page(path, lang, canonical = path) {
  const file = output + path.replace(/\/$/, '') + '/index.html'
  const html = await readFile(file, 'utf8')
  const doc = parser.parseFromString(html, 'text/html')
  verifyAnalytics(doc, path)
  assert.equal(doc.querySelector('link[rel="icon"]')?.getAttribute('href'), '/blog-mark.svg', file + ' 缺少博客图标')
  assert.equal(doc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'), '/blog-touch.png', file + ' 缺少主屏幕图标')
  assert.equal(doc.documentElement.lang, lang, file + ' 页面语言不正确')
  if (canonical) {
    const link = doc.querySelector('link[rel="canonical"]')
    assert.equal(link?.getAttribute('href'), site + canonical, file + ' 规范地址不正确')
  }
  return doc
}

function verifyEntries(doc, items, path, prefix) {
  const rows = [...doc.querySelectorAll('.entries li[data-id]')]
  assert.deepEqual(rows.map(row => row.dataset.id), items.map(post => String(post.public_id)), path + ' 文章列表不一致')
  rows.forEach((row, i) => {
    const post = items[i]
    assert.equal(row.querySelector('a')?.getAttribute('href'), prefix + '/post/' + post.public_id, path + ' 文章链接不正确')
    assert.equal(row.querySelector('.entry-title > span')?.textContent, post.title, path + ' 列表标题不正确')
    const thumbnail = row.querySelector('.entry-cover')
    assert.equal(thumbnail?.getAttribute('src'), post.cover?.thumbnail, path + ' 列表封面不正确')
    if (thumbnail) assert.equal(thumbnail.getAttribute('loading'), 'lazy', path + ' 列表应按需加载小图')
  })
}

async function verifyArticle(post, lang, prefix, fallback) {
  const originalPath = '/post/' + post.public_id
  const path = prefix + originalPath
  const doc = await page(path, lang, fallback ? originalPath : path)
  const robots = doc.querySelector('meta[name="robots"]')?.content || ''
  assert.equal(/\bnoindex\b/i.test(robots), fallback, path + ' 索引策略不正确')
  const contentLang = fallback ? 'zh-CN' : lang
  const title = doc.querySelector('.story h1')
  assert.equal(doc.title, post.title + ' · ' + blogTitles[lang], path + ' 标签页应保留文章标题')
  assert(doc.querySelector('.back[href="'+prefix+(post.archived ? '/archive/' : '/post/')+'"]'), path + ' 返回目录不正确')
  assert.equal(title?.textContent, post.title, path + ' 文章标题不正确')
  assert.equal(title.lang, contentLang, path + ' 标题语言不正确')
  assert.equal(doc.querySelector('.meta time')?.dateTime, post.created_at, path + ' 发布日期不正确')
  for (const selector of ['time', '.duration']) {
    assert(doc.querySelector('.meta ' + selector + ' svg[aria-hidden="true"]'), path + ' 缺少日期或时长图标')
  }
  const cover = doc.querySelector('.story-cover')
  assert.equal(Boolean(cover), Boolean(post.cover), path + ' 封面显示不正确')
  assert.equal(doc.querySelector('meta[property="og:image"]')?.content, site + (post.cover?.src ?? '/moon.webp'))
  if (post.cover) {
    const { src, thumbnail, width, height } = post.cover
    for (const file of [src, thumbnail]) {
      assert.match(file, /^\/media\/[a-f0-9]{32}\.webp$/, path + ' 封面未本地化')
      images.add(file)
    }
    assert.equal(cover.getAttribute('href'), src)
    assert.equal(cover.querySelector('img')?.getAttribute('src'), thumbnail)
    assert.equal(doc.querySelector('meta[property="og:image:width"]')?.content, String(width))
    assert.equal(doc.querySelector('meta[property="og:image:height"]')?.content, String(height))
    assert.equal(doc.querySelector('meta[name="twitter:image"]')?.content, site + src)
    if (!fallback) assert.equal(JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'][0].image, site + src)
  }
  const article = doc.querySelector('article#content')
  assert(article, path + ' 缺少静态正文')
  assert.equal(article.lang, contentLang, path + ' 正文语言不正确')
  const notice = doc.querySelector('.translation-note')
  assert.equal(Boolean(notice), Boolean(post.machineTranslated), path + ' 机译提示不正确')
  if (notice) {
    assert.equal(notice.querySelector('a[hreflang="zh-CN"]')?.getAttribute('href'), originalPath)
    assert.match(notice.textContent, lang === 'ja' ? /機械翻訳.*誤り/ : /machine translation.*errors/i)
  }
  const original = parser.parseFromString(post.html, 'text/html')
  assert(article.textContent.replace(/\s+/g, '') === original.body.textContent.replace(/\s+/g, ''), path + ' 正文与快照不一致')
  for (const selector of ['pre', 'table', 'img']) {
    assert.equal(article.querySelectorAll(selector).length, original.querySelectorAll(selector).length,
      path + ' 渲染后数量变化：' + selector)
  }
  for (const heading of post.headings) {
    assert.equal(doc.getElementById(heading.id)?.textContent, heading.text, path + ' 标题锚点缺失或内容不正确 ' + heading.id)
  }
  assert(!article.querySelector('source[srcset],img[srcset],[src*="img.lunalbl.com"],[href*="img.lunalbl.com"]'),
    path + ' 仍含未处理的图片来源')
  for (const icon of article.querySelectorAll('.link-favicon')) {
    const parent = icon.parentElement
    assert(parent.matches('a[target="_blank"]') && !parent.querySelector('img,code'), path + ' 图标只应出现在站外文字链接中')
    assert.equal(icon.getAttribute('aria-hidden'), 'true')
    const asset = /^background-image:url\((\/link-icons\/[a-f0-9]{32}\.png)\)$/.exec(icon.getAttribute('style'))
    assert(asset, path + ' 外链图标应从本站加载')
    icons.add(asset[1])
  }
  for (const img of article.querySelectorAll('img')) {
    const src = img.getAttribute('src')
    assert.match(src, /^\/media\/[a-f0-9]{32}\.(?:webp|gif)$/, path + ' 正文图片未本地化')
    assert(img.width > 0 && img.height > 0, path + ' 缺少图片尺寸')
    imageCount++
    images.add(src)
  }
  if (post.slug !== String(post.public_id)) {
    const alias = await page(prefix + '/post/' + post.slug, lang, path)
    assert(alias.querySelector('meta[http-equiv="refresh" i]')?.content.includes(path)
      || [...alias.links].some(a => a.getAttribute('href')?.endsWith(path)), path + ' 旧别名未指向正文')
  }
}

assert(posts.length > 0, '不能发布空站')
const ids = new Set(posts.map(post => post.public_id))
for (const { lang, prefix, published, index } of locales) {
  const byId = new Map(published.map(post => [post.public_id, post]))
  assert.equal(byId.size, published.length, lang + ' 存在重复文章')
  for (const id of byId.keys()) assert(ids.has(id), lang + ' 译文缺少已发布原文 ' + id)
  const all = posts.map(post => ({ ...(byId.get(post.public_id) ?? post), archived: post.archived }))
  const items = all.filter(post => !post.archived)
  const historical = all.filter(post => post.archived)
  const home = await page(prefix + '/', lang)
  assert.equal(home.title, blogTitles[lang], lang + ' 首页标签页标题不正确')
  assert.equal(home.querySelector('meta[property="og:title"]')?.content, home.title, lang + ' 首页分享标题不正确')
  assert.equal(home.querySelector('.studio-link')?.getAttribute('href'),
    site.startsWith('https:') ? '/dashboard' : classic + '/dashboard', lang + ' 缺少站长入口')
  const intro = settings[lang === 'zh-CN' ? 'zh' : lang]
  for (const [key, selector] of [['greeting', 'h1'], ['byline', '.byline'], ['bio', 'blockquote.bio']]) {
    const actual = home.querySelector('.intro ' + selector)?.textContent
    assert.equal(actual, intro[key] || settings.zh[key], lang + ' 首页字段不一致 ' + key)
  }
  const projects = [...home.querySelectorAll('.projects .menu a')].map(a => a.getAttribute('href'))
  assert.deepEqual(projects, ['home','images','status'].map(key => settings.links[key]), lang + ' 项目入口不匹配')
  assert.deepEqual([...home.querySelectorAll('.projects .menu a')].map(a => a.dataset.project),
    ['home','images','status'], lang + ' 项目归类不正确')
  verifyEntries(home, items.slice(0, 5), prefix + '/', prefix)
  const illustration = home.querySelector('.intro img')?.getAttribute('src')
  assert(illustration, '首页缺少介绍插画')
  const illustrationUrl = new URL(illustration, site)
  assert.equal(illustrationUrl.origin, site, '首页插画应由阅读站提供')
  const illustrationFile = await stat(output + illustrationUrl.pathname)
  assert(illustrationFile.isFile() && illustrationFile.size > 0, '首页插画文件无效')

  const archive = await page(prefix + '/post/', lang, items.length ? prefix + '/post/' : null)
  verifyEntries(archive, items, prefix + '/post/', prefix)
  assert(archive.querySelector('a[href="'+prefix+'/archive/"]'), '缺少历史归档入口')
  const history = await page(prefix + '/archive/', lang, historical.length ? prefix + '/archive/' : null)
  verifyEntries(history, historical, prefix + '/archive/', prefix)
  if (historical.length) expected.push(site + prefix + '/archive/')
  const tagIndex = await page(prefix + '/tag/', lang, tags.size ? prefix + '/tag/' : null)
  const tagLinks = new Set([...tagIndex.querySelectorAll('.tagbar a')].map(link => link.getAttribute('href')))
  assert.equal(tagLinks.size, tags.size, lang + ' 标签收录范围不正确')
  expected.push(site + prefix + '/')
  if (items.length) expected.push(site + prefix + '/post/')
  if (tags.size) expected.push(site + prefix + '/tag/')
  for (const slug of tags) {
    const path = prefix + '/tag/' + slug
    assert(tagLinks.has(path), '标签索引缺少链接 ' + path)
    const tagged = items.filter(post => post.tags.some(tag => tag.slug === slug))
    verifyEntries(await page(path, lang), tagged, path, prefix)
    expected.push(site + path)
  }
  for (const name of ['notes', 'gallery', 'friends', 'guestbook']) {
    const path = prefix + '/' + name + '/'
    const published = enabled && !preview && name !== 'guestbook' && sections[name].length > 0
    const section = await page(path, lang, published ? path : null)
    if (published) expected.push(site + path)
    assert.equal(Boolean(section.querySelector('meta[name=robots][content*=noindex]')), !published, path + ' 索引策略错误')
    assert(section.querySelector('main h1')?.textContent.trim(), path + ' 栏目页缺少标题')
    assert.equal(Boolean(section.querySelector('[data-sample]')), preview, path + ' 样例标记错误')
    if (!preview) assert(!section.querySelector('.local-letter'), '普通构建不能包含演示留言')
    if (name === 'guestbook') {
      assert.equal(Boolean(section.querySelector('#book[data-endpoint]')), enabled, path + ' 留言接口状态错误')
      assert.equal(Boolean(section.querySelector('#book form.compose')), enabled || preview, path + ' 留言表单状态错误')
      continue
    }
    const entries = sections[name]
    if (name === 'friends') {
      const links = [...section.querySelectorAll('.friend-list a')]
      assert.deepEqual(links.map(link=>link.getAttribute('href')), entries.map(row=>row.url))
      for (const link of links) {
        const icon = link.querySelector('img')?.getAttribute('src')
        if (icon) {
          assert.match(icon,/^\/(?:link-icons\/[a-f0-9]{32}\.png|suzi-jay\.svg)$/)
          icons.add(icon)
        }
        assert(link.relList.contains('noopener') && link.relList.contains('noreferrer'))
      }
      continue
    }
    const selector = name === 'notes' ? '.notes article' : '.album'
    const blocks = section.querySelectorAll(selector)
    assert.equal(blocks.length, entries.length, path + ' 内容数量不一致')
    entries.forEach((entry, i) => {
      const block = blocks[i]
      assert.equal(block.querySelector('time').dateTime, entry.date)
      if (name === 'notes') assert.equal(block.querySelector('p').textContent,entry.text)
      if (name === 'gallery' && !preview) assert.equal(block.querySelector('h2').textContent,entry.title)
      const links = block.querySelectorAll('a[data-image]')
      assert.equal(links.length,entry.images.length)
      entry.images.forEach((photo,j) => {
        const img = links[j].querySelector('img')
        assert.equal(links[j].getAttribute('href'),photo.src)
        assert.equal(img.getAttribute('src'),photo.thumbnail)
        assert(img.width > 0 && img.height > 0)
        for (const file of [photo.src,photo.thumbnail]) {
          assert.match(file,/^\/media\/[a-f0-9]{32}\.webp$/)
          images.add(file)
        }
      })
    })
  }
  const missingPath = prefix ? prefix + '/404/index.html' : '/404.html'
  const missing = parser.parseFromString(await readFile(output+missingPath, 'utf8'), 'text/html')
  verifyAnalytics(missing, '/404/')
  assert.equal(missing.documentElement.lang, lang)
  assert(missing.querySelector('.missing a[href="'+prefix+'/search/"]'))

  const searchPage = await page(prefix + '/search/', lang, null)
  assert.equal(searchPage.querySelector('[data-search]')?.dataset.search, index, lang + ' 搜索页索引地址不正确')
  verifyEntries(searchPage, items, prefix + '/search/', prefix)
  const entries = JSON.parse(await readFile(output + index, 'utf8'))
  assert.equal(entries.length, items.length, lang + ' 搜索索引数量不正确')
  const content = new Map(entries)
  for (const post of all) {
    if (post.archived) assert(!content.has(post.public_id), lang + ' 归档文章仍在搜索索引中 ' + post.public_id)
    else assert(content.get(post.public_id) === post.text, lang + ' 未收录最新正文 ' + post.public_id)
    const fallback = !byId.has(post.public_id)
    if (!fallback) expected.push(site + prefix + '/post/' + post.public_id)
    await verifyArticle(post, lang, prefix, fallback)
  }
}
assert.deepEqual(locations.sort(), expected.sort(), '站点地图和公开页面不一致')
const searchFiles = (await readdir(output)).filter(name => /^search-(?:(?:en|ja)-)?[a-f0-9]{16}\.json$/.test(name))
assert.deepEqual(searchFiles.sort(), locales.map(({ index }) => index.slice(1)).sort(), '静态搜索索引遗漏或过期')
for (const asset of [...images, ...icons, ...fonts]) assert((await stat(output + asset)).size > 0, asset + ' 缺失')
const media = (await readdir(output + '/media')).map(name => '/media/' + name)
assert.deepEqual(media.sort(), [...images].sort(), '产物中存在遗漏或不再引用的插图或封面')
window.close()
console.log('静态站校验通过，' + posts.length + ' 篇原文，英文译文 ' + translations.en.length + ' 篇，日文译文 ' +
  translations.ja.length + ' 篇，' + tags.size + ' 个标签，三语页面共 ' + imageCount +
  ' 处正文插图，' + posts.filter(post => post.cover).length + ' 篇有封面，' + icons.size + ' 个本地图标文件。已校验首页、归档、栏目、标签、旧别名、回退页、规范链接、站点地图、标题与正文、静态搜索和字体。')
