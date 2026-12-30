import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import subsetFont from 'subset-font'

// Only the anonymous key is needed. Never copy the Next.js server environment into Vite.
const env = existsSync('../.env.local') ? parseEnv(await readFile('../.env.local', 'utf8')) : {}
for (const key of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_IMGBED_ORIGIN',
  'READER_SITE_ORIGIN', 'READER_CLASSIC_ORIGIN', 'READER_RECORD_VIEWS', 'READER_TRANSLATIONS_ENABLED', 'READER_SECTIONS_ENABLED']) {
  if (env[key]) process.env[key] ??= env[key]
}

function origin(value) {
  const url = new URL(value)
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('阅读站和经典版需使用 HTTPS 源地址或本地调试地址')
  }
  return url.origin
}

const site = origin(process.env.READER_SITE_ORIGIN || 'http://localhost:4321')
const classic = origin(process.env.READER_CLASSIC_ORIGIN || 'http://localhost:3000')
if (site === classic) throw new Error('经典版与静态阅读站需使用独立地址')
if (site.startsWith('https:') && !classic.startsWith('https:')) throw new Error('正式阅读站需要 HTTPS 经典版地址')
const views = process.env.READER_RECORD_VIEWS === 'true'
const preview = process.argv.includes('--preview-sections')
const enabled = process.env.READER_SECTIONS_ENABLED === 'true'
if (preview && (views || enabled || ![site,classic].every(origin => ['localhost','127.0.0.1'].includes(new URL(origin).hostname)))) {
  throw new Error('栏目样例仅限本机预览，请关闭正式栏目和阅读计数')
}
const { getPosts, serializeSearch } = await import('../src/lib/content.ts')
const { IMGBED_ORIGIN: imageHost } = await import('../../src/lib/image-hosts.ts')
const { defaultSiteSettings, siteSettings } = await import('../../src/features/studio/settings.ts')
let settings = defaultSiteSettings(imageHost)
if (enabled) {
  const { createPublicClient } = await import('../../src/lib/supabase/public.ts')
  const { data, error } = await createPublicClient().rpc('read_published_settings')
  if (error) throw new Error('读取首页设置失败：' + error.message)
  if (data !== null) settings = siteSettings.parse(data)
}
const { posts, translations, sections: live, source } = await getPosts(preview)
const sections = preview ? (await import('../src/lib/sections.ts')).sampleSections(posts, imageHost) : live
await mkdir('.cache', { recursive: true })

function hash(data) {
  return createHash('sha256').update(data).digest('hex').slice(0, 16)
}

async function writeSearch(locale) {
  const data = serializeSearch(posts, locale && translations[locale])
  const path = '/search-' + (locale ? locale + '-' : '') + hash(data) + '.json'
  await writeFile('public' + path, data)
  return path
}

const search = await writeSearch()
const searches = { en: await writeSearch('en'), ja: await writeSearch('ja') }
const fontSource = '../node_modules/@fontsource/lxgw-wenkai/files/lxgw-wenkai-extra-400-normal.woff2'
const font = await readFile(fontSource)
const navigation = '最近文章索引写作笔记精选全部最新发布更新按年归档搜索清空没有找到相关文章请更换关键词标题与正文标签目录分类阅读返回新版经典版个人主页上一篇下一篇一二三四五六七八九十年月日篇条分享打赏评论留言参与讨论继续加载暂时无法连接打开链接复制代码已失败请手动展开收起关闭前往更多深浅明暗色日夜间模式回到顶部分钟查看大图上一张下一张此页面不存在公众您访问的可能已移动或撤回第页显示所有，。：；「」（）！？、‘’“”·—…《》'
const allPosts = [...posts, ...translations.en, ...translations.ja]
const titles = navigation + settings.zh.greeting + settings.en.greeting + settings.ja.greeting + '碎片相册友人留言簿更多图床状态监控正在整理中文原文英语日语返回你好，我是。こんにちは、です。即将访问站外链接'
  + '写留言申请友链文章封面未找到这个页面笔记站点'
  + sections.gallery.map(album => album.title).join('') + sections.friends.map(friend => friend.title).join('')
  + allPosts.map(post => post.title + post.tags.map(tag => tag.name).join('')).join('')
const unique = text => Array.from(new Set(text.replace(/[\x00-\xff]/g, ''))).sort().join('')
const indexCharacters = unique(titles)
const otherCharacters = unique(allPosts.map(post => post.text + post.excerpt).join(''))
  .split('').filter(c => !indexCharacters.includes(c)).join('')
const fonts = []
for (const characters of [indexCharacters, otherCharacters]) {
  if (!characters) continue
  const path = 'fonts/body-' + hash(characters + hash(font)) + '.woff2'
  if (!existsSync('public/' + path)) {
    const output = await subsetFont(font, characters, { targetFormat: 'woff2' })
    await writeFile('public/' + path, output)
  }
  fonts.push('/' + path)
}
const current = new Set([search, ...Object.values(searches), ...fonts])
for (const [dir, pattern] of [['/', /^search-(?:(?:en|ja)-)?[a-f0-9]{16}\.json$/], ['/fonts/', /^body-[a-f0-9]{16}\.woff2$/]]) {
  for (const file of await readdir('public' + dir)) {
    if (pattern.test(file) && !current.has(dir + file)) await unlink('public' + dir + file)
  }
}
await writeFile('.cache/posts.json', JSON.stringify(posts))
await writeFile('.cache/sections.json', JSON.stringify(sections))
await writeFile('.cache/translations.json', JSON.stringify(translations))
const config = { site, classic, imageHost, views, fonts, search, searches, enabled, preview, settings, studio: '' }
await writeFile('.cache/site.json', JSON.stringify(config))
if (preview) await writeFile('.cache/studio-seed.json', JSON.stringify({ config, posts, translations, sections, source }))
console.log((preview ? '仅本机样例' : '公开栏目') + ' · 碎片 ' + sections.notes.length + ' · 相册 ' + sections.gallery.length + ' · 友人 ' + sections.friends.length)
console.log('已生成 ' + posts.length + ' 篇公开文章、' + translations.en.length + ' 篇英文译文、'
  + translations.ja.length + ' 篇日文译文、三语搜索索引和本地字体')
