import { cp, lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import subsetFont from 'subset-font'
import { readerOrigin } from '../../src/lib/reader-url.ts'

const site = readerOrigin(process.env.READER_SITE_ORIGIN || 'http://localhost:4321')
const classic = readerOrigin(process.env.READER_CLASSIC_ORIGIN || 'http://localhost:3000')
if (site === classic || (site.startsWith('https:') && !classic.startsWith('https:'))) {
  throw new Error('阅读站和经典版需要不同的源地址，线上使用 HTTPS')
}

// Never copy a previous static export, local media or a search snapshot into Pages.
const out = resolve('dist')
await mkdir(out, { recursive: true })
if ((await lstat(out)).isSymbolicLink()) throw new Error('dist 不能是链接')
if (await realpath(out) !== resolve(await realpath('.'), 'dist')) throw new Error('输出目录错误')
await rm(out, { recursive: true })
await mkdir(out + '/fonts', { recursive: true })
const routes = JSON.parse(await readFile('public/_routes.json', 'utf8'))
for (const path of [...routes.exclude, '/_routes.json']) {
  if (path === '/robots.txt' || path.includes('*') || /\/(?:navigation|reading)\.woff2$/.test(path)) continue
  await cp('public' + path, out + path)
}
await cp('link-icons', out + '/link-icons', { recursive:true })
await cp('.cache/runtime/client/_astro', out + '/_astro', { recursive:true })
const worker = await readFile('public/_worker.js', 'utf8')
const marker = '/* BUILD_ORIGINS */ {}'
if (!worker.includes(marker)) throw new Error('缺少阅读站域名占位符')
await writeFile(out + '/_worker.js', worker.replace(marker, () => JSON.stringify({ site, classic })))
await writeFile(out + '/robots.txt', 'User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /admin/\nDisallow: /auth/\nDisallow: /api/\nSitemap: ' + site + '/sitemap.xml\n')

// Preload only the interface glyphs. A second, lazy font covers common CJK
// headings without having to rebuild a font each time a title changes.
const font = await readFile('../node_modules/@fontsource/lxgw-wenkai/files/lxgw-wenkai-extra-400-normal.woff2')
const labels = await readFile('src/lib/i18n.ts','utf8') + await readFile('../src/features/studio/settings.ts','utf8')
const navigation = new Set(labels.replace(/[\x00-\xff]/g, ''))
const common = new Set()
const decoder = new TextDecoder('gb18030')
for (let zone = 0xb0; zone <= 0xd7; zone++) {
  for (let index = 0xa1; index <= 0xfe; index++) {
    const character = decoder.decode(Uint8Array.of(zone, index))
    if (!navigation.has(character)) common.add(character)
  }
}
for (const [name, characters] of [['navigation', navigation], ['reading', common]]) {
  const data = await subsetFont(font, [...characters].join(''), { targetFormat: 'woff2' })
  await writeFile(out + '/fonts/' + name + '.woff2', data)
}
console.log('Pages 已生成阅读站脚本、样式、字体、图标与路由。')
