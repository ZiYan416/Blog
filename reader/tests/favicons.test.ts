import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFavicons } from '../src/lib/favicons.ts'
import { renderMarkdown } from '../src/lib/markdown.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const localImage = async () => ({ src: '/media/test.webp', width: 80, height: 60 })

describe('文章外链图标', () => {
  it('同段同域名只标第一个文字链接，保留标题、搜索内容、加粗、代码、站内跳转和配图', async () => {
    const source = [
      '## [标题](https://github.com/project)',
      '',
      '[一级](https://github.com/a) **[二级](https://github.com/b)** [异站](https://developer.huawei.com/a)',
      '',
      '[第三个](https://github.com/c)',
      '',
      '- [列表一](https://github.com/a)',
      '- [列表二](https://github.com/b)',
      '',
      '| 左 | 右 |',
      '| --- | --- |',
      '| [表格一](https://github.com/a) | [表格二](https://github.com/b) |',
      '',
      '[![图](https://img.lunalbl.com/file/test.png)](https://github.com/a) [`code`](https://github.com/b) [末尾](https://github.com/c)',
      '',
      '[站内](/post/100024) [旧址](https://lunalbl.com/post/old) [首页](https://blog.suzijay.com/) [锚点](#hello) [邮箱](mailto:a@b.com)',
    ].join('\n')
    const paths = new Map([['old', 100024]])
    const before = await renderMarkdown(source, paths, localImage)
    const icon = vi.fn(async () => '/link-icons/76d20f347b0f019299897627f1b306cd.png')
    const after = await renderMarkdown(source, paths, localImage, icon)
    const doc = JSDOM.fragment(after.html)
    expect(after.text).toBe(before.text)
    expect(after.headings).toEqual(before.headings)
    expect(doc.querySelectorAll('img')).toHaveLength(1)
    expect(doc.querySelector('strong a')?.textContent).toBe('二级')
    expect(doc.querySelector('a[href="/post/100024"]')).toBeTruthy()
    expect([...doc.querySelectorAll('a > .link-favicon:first-child')].map(el => el.parentNode?.textContent))
      .toEqual(['标题', '一级', '异站', '第三个', '列表一', '列表二', '表格一', '表格二', '末尾'])
    expect(doc.querySelector('a .link-favicon')?.getAttribute('aria-hidden')).toBe('true')
    expect(doc.querySelector('a .link-favicon')?.getAttribute('style')).toMatch(/^background-image:url\(\/link-icons\/[a-f0-9]{32}\.png\)$/)
    expect(doc.querySelector('a[href="https://github.com/project"]')?.getAttribute('rel')).toBe('noopener noreferrer')
    expect(doc.querySelector('a[href="https://github.com/project"]')?.getAttribute('target')).toBe('_blank')
  })

  it('只请求公开域名，复用本地文件并跨页面合并网络请求，图标缺失时保留外链', async () => {
    const root = await mkdtemp(join(tmpdir(), 'reader-icons-'))
    try {
      vi.spyOn(process, 'cwd').mockReturnValue(root)
      const bundled = join(root, 'link-icons')
      await mkdir(bundled)
      await sharp({ create: { width: 32, height: 32, channels: 4, background: 'red' } }).png()
        .toFile(join(bundled, 'github.com.png'))
      const jpeg = await sharp({ create: { width: 16, height: 16, channels: 3, background: 'blue' } }).jpeg().toBuffer()
      const fetch = vi.fn(async (endpoint: string) => {
        const missing = endpoint.includes('unknown.org')
        return new Response(new Uint8Array(jpeg), {
          status: missing ? 404 : 200, headers: { 'Content-Type': 'image/jpeg' },
        })
      })
      vi.stubGlobal('fetch', fetch)
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const icons = await createFavicons()
      const source = [
        '[仓库](https://github.com/user) [其他](https://www.microsoft.com/private?q=secret#x)',
        '[缺失](https://unknown.org/x) [内网](http://192.168.1.10/a) [主机](http://intranet)',
        '[IP](http://[::1]/) [局域网](http://local.home.arpa/) [保留](https://docs.localhost/)',
        '[凭据](https://name:password@secure.org/) [本机](http://printer.local/)',
      ].join('\n')
      const [first, second] = await Promise.all([source, source].map(markdown =>
        renderMarkdown(markdown, new Map(), localImage, icons.localize)))
      expect(first.html).toEqual(second.html)
      const article = JSDOM.fragment(first.html)
      expect(article.querySelectorAll('.link-favicon')).toHaveLength(2)
      expect(article.querySelector('a[href^="https://github.com/"] .link-favicon.ink')).toBeTruthy()
      expect(first.html).toContain('href="https://unknown.org/x"')
      expect(warn).toHaveBeenCalledOnce()
      expect(fetch.mock.calls.map(([endpoint]) => endpoint)).toEqual([
        'https://www.google.com/s2/favicons?domain=www.microsoft.com&sz=32',
        'https://www.google.com/s2/favicons?domain=unknown.org&sz=32',
      ])
      await icons.publish()
      const output = join(root, 'public', 'link-icons')
      expect(await readdir(output)).toHaveLength(2)
      const next = await createFavicons()
      const path = await next.localize('www.microsoft.com')
      expect(fetch).toHaveBeenCalledTimes(2)
      expect(path).toMatch(/^\/link-icons\/[a-f0-9]{32}\.png$/)
      expect(first.html).toContain(path)
      await next.publish()
      expect(await readdir(output)).toHaveLength(1)
      expect(await sharp(await readFile(join(root, 'public', path!))).metadata())
        .toMatchObject({ format: 'png', width: 32, height: 32 })
    } finally {
      await rm(root, { recursive: true })
    }
  })
})
