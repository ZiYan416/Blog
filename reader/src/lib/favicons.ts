import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const generatedName = /^[a-f0-9]{32}\.png$/
const publicName = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/
const reserved = /\.(?:localhost|local|localdomain|lan|home|internal|arpa|corp|onion|example|invalid|test)$/
const maxBytes = 128 * 1024

async function download(hostname: string) {
  // 只发送公开域名。原链接的路径、参数和片段始终留在本地。
  const endpoint = 'https://www.google.com/s2/favicons?domain=' + hostname + '&sz=32'
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(4000) })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  if (!/^image\/(?:png|jpeg)(?:;|$)/i.test(response.headers.get('content-type') ?? '')) throw new Error('图标格式不符')
  if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('图标过大')
  return Buffer.from(await response.arrayBuffer())
}

export async function createFavicons() {
  const bundled = join(process.cwd(), 'link-icons')
  const cache = join(process.cwd(), '.cache', 'link-icons')
  const output = join(process.cwd(), 'public', 'link-icons')
  await mkdir(cache, { recursive: true })
  const requests = new Map<string, Promise<string | undefined>>()
  const files = new Map<string, Buffer>()

  async function resolve(hostname: string) {
    const preset = join(bundled, hostname + '.png')
    const path = existsSync(preset) ? preset : join(cache, hostname + '.png')
    try {
      const cached = existsSync(path)
      const data = cached ? await readFile(path) : await download(hostname)
      if (data.length > maxBytes) throw new Error('图标过大')
      const image = sharp(data, { limitInputPixels: 256 * 256 })
      const { format, width, height } = await image.metadata()
      if (!['png', 'jpeg'].includes(format) || width < 12 || height < 12) throw new Error('图标格式或尺寸不符')
      const png = await image.resize(32, 32, { fit: 'contain', background: 'transparent' }).png().toBuffer()
      if (!cached) await writeFile(path, png)
      const name = createHash('sha256').update(png).digest('hex').slice(0, 32) + '.png'
      files.set(name, png)
      return '/link-icons/' + name
    } catch (error) {
      console.warn('未获取网站图标，保留文字链接：', hostname, error instanceof Error ? error.message : error)
    }
  }

  function localize(hostname: string) {
    if (!publicName.test(hostname) || reserved.test(hostname) || hostname.length > 249) return
    const existing = requests.get(hostname)
    if (existing) return existing
    const task = resolve(hostname)
    requests.set(hostname, task)
    return task
  }

  async function publish() {
    await mkdir(output, { recursive: true })
    for (const name of await readdir(output)) {
      if (generatedName.test(name) && !files.has(name)) await unlink(join(output, name))
    }
    for (const [name, png] of files) await writeFile(join(output, name), png)
  }
  return { localize, publish }
}
