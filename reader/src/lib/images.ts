import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { getHighResolutionImageUrl } from '../../../src/features/posts/image-url'
import { isReaderImage, resolveImgBedUrl } from '../../../src/lib/image-hosts'

const MAX_BYTES = 25 * 1024 * 1024
const generatedName = /^[a-f0-9]{32}\.(?:webp|gif)$/

// 只为旧文封面开放这些图片路径，正文仍只允许自有图床与公开存储。
const legacyPaths = new Map([
  ['s2.loli.net', /^\/\d{4}\/\d\d\/\d\d\/[^/]+\.png$/i],
  ['www.drwindows.de', /^\/news\/wp-content\/uploads\/\d{4}\/\d\d\/[^/]+\.jpg$/i],
  ['pic2.zhimg.com', /^\/v2-[^/]+\.jpg$/i],
  ['www.bunian.cn', /^\/wp-content\/uploads\/\d{4}\/\d\d\/[^/]+\.png$/i],
  ['p5.itc.cn', /^\/q_70\/[^/]+\/\d{8}\/[^/]+\.png$/i],
])

function legacyCover(url: URL) {
  if (legacyPaths.get(url.hostname)?.test(url.pathname)) return url
  if (['tse1-mm.cn.bing.net', 'ts3.tc.mm.bing.net'].includes(url.hostname) && /^\/th\/id\/OIP-C\.[^/]+$/.test(url.pathname)) {
    return new URL(getHighResolutionImageUrl(url.href))
  }
  // GitHub 的 raw 链接会重定向，直接使用其静态域名，禁止跟随任意重定向。
  if (url.hostname === 'github.com' && /^\/[\w.-]+\/[\w.-]+\/raw\/main\/[^/]+\/[^/]+\.png$/i.test(url.pathname)) {
    url.hostname = 'raw.githubusercontent.com'
    url.pathname = url.pathname.replace('/raw/main/', '/main/')
    return url
  }
  throw new Error('不支持的封面来源或路径：' + url.hostname)
}

export function trustedSource(src: string, storageOrigin: string, kind: '正文' | '封面') {
  const url = new URL(resolveImgBedUrl(src))
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new Error(kind + '图片必须使用可信的 HTTPS 地址')
  }
  url.hash = ''
  if (isReaderImage(url, storageOrigin)) return url
  if (kind === '封面') return legacyCover(url)
  throw new Error('不支持的正文图片来源或路径：' + url.hostname)
}

export function imageSource(src: string, storageOrigin: string) {
  return trustedSource(src, storageOrigin, '正文')
}

function hash(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex').slice(0, 32)
}

async function fetchImage(url: URL, kind: '正文' | '封面') {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(kind === '正文' ? 45_000 : 15_000) })
  if (!response.ok) throw new Error(kind + '图片请求失败，HTTP ' + response.status)
  if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error(kind + '图片超过 25 MB')
  const input = Buffer.from(await response.arrayBuffer())
  if (input.length > MAX_BYTES) throw new Error(kind + '图片超过 25 MB')
  return input
}

export async function download(url: URL) {
  const input = await fetchImage(url, '正文')
  const image = sharp(input)
  const { format, pages } = await image.metadata()
  if (format === 'webp' || format === 'gif') return input
  if (!['jpeg', 'png', 'avif', 'heif'].includes(format) || (pages && pages > 1)) {
    throw new Error('不支持的正文图片格式：' + format)
  }
  return image.autoOrient().webp({ lossless: format === 'png', quality: 90 }).toBuffer()
}

export async function downloadCover(url: URL) {
  const image = sharp(await fetchImage(url, '封面'))
  const { format } = await image.metadata()
  if (!['jpeg', 'png', 'avif', 'heif', 'gif', 'webp'].includes(format)) {
    throw new Error('不支持的封面格式：' + format)
  }
  return image.autoOrient().resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer()
}

export async function createMedia(storageOrigin: string) {
  const cache = join(process.cwd(), '.cache', 'images')
  const output = join(process.cwd(), 'public', 'media')
  await mkdir(cache, { recursive: true })
  const files = new Map<string, string>()
  const covers = new Map<string, ReturnType<typeof prepareCover>>()

  async function localize(src: string) {
    const url = imageSource(src, storageOrigin)
    // 博客上传的路径不可变，下载缓存按源地址寻址，发布文件按实际内容寻址。
    const path = join(cache, hash(url.href))
    const data = existsSync(path) ? await readFile(path) : await download(url)
    const { width, height, pageHeight, format } = await sharp(data).metadata()
    const name = hash(data) + '.' + format
    if (!generatedName.test(name)) throw new Error('正文图片缓存格式无效：' + name)
    if (!existsSync(path)) await writeFile(path, data)
    files.set(name, path)
    return { src: '/media/' + name, width, height: pageHeight ?? height }
  }

  async function prepareCover(url: URL, preview = false) {
    const path = join(cache, hash('cover:1920:' + url.href))
    const bounds = preview ? [720, 900] : [176, 100]
    const thumbPath = join(cache, hash('thumbnail:inside:' + bounds.join('x') + ':' + url.href))
    const full = existsSync(path) ? await readFile(path) : await downloadCover(url)
    const { width, height, format } = await sharp(full).metadata()
    if (format !== 'webp') throw new Error('封面缓存格式无效')
    const thumb = existsSync(thumbPath) ? await readFile(thumbPath)
      : await sharp(full).resize(bounds[0], bounds[1], { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
    if (!existsSync(path)) await writeFile(path, full)
    if (!existsSync(thumbPath)) await writeFile(thumbPath, thumb)
    const name = hash(full) + '.webp'
    const thumbName = hash(thumb) + '.webp'
    files.set(name, path)
    files.set(thumbName, thumbPath)
    return { src: '/media/' + name, thumbnail: '/media/' + thumbName, width, height }
  }

  async function localizeCover(src: string | null, id: number) {
    if (!src) return null
    try {
      const url = trustedSource(src, storageOrigin, '封面')
      const task = covers.get(url.href) ?? prepareCover(url)
      covers.set(url.href, task)
      return await task
    } catch (error) {
      console.warn('文章 ' + id + ' 已跳过封面：', error instanceof Error ? error.message : error)
      return null
    }
  }

  async function publish() {
    await mkdir(output, { recursive: true })
    for (const name of await readdir(output)) {
      if (generatedName.test(name) && !files.has(name)) await unlink(join(output, name))
    }
    for (const [name, path] of files) await copyFile(path, join(output, name))
  }

  const localizePhoto = (src: string) => prepareCover(imageSource(src, storageOrigin), true)
  return { localize, localizeCover, localizePhoto, publish }
}
