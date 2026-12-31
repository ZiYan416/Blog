import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPosts, serializeSearch } from '../src/lib/content.ts'
import { createMedia, imageSource } from '../src/lib/images.ts'
import { renderMarkdown } from '../src/lib/markdown.ts'

const storage = 'https://example.supabase.co'
const source = 'https://img.lunalbl.com/file/blog/diagram.png'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('三语阅读快照', () => {
  const original = {
    public_id: 100012, slug: 'first', title: '中文标题', content: '中文正文', excerpt: null, cover_image: null,
    featured: true, published: true, post_tags: [{ tag: { name: '随笔', slug: 'notes' } }],
    created_at: '2026-01-01T00:00:00Z', published_at: '2026-01-01T11:00:00Z', updated_at: '2026-01-02T00:00:00Z',
  }
  const english = { locale: 'en', source_revision: 2, is_machine: true, title: 'Hello', excerpt: 'English', content: '## Hello', updated_at: '2026-01-05T00:00:00Z' }
  const japanese = { locale: 'ja', source_revision: 2, is_machine: false, title: '日記', excerpt: '', content: '日本語の本文', updated_at: '2026-01-01T12:00:00Z' }

  function response(rows: unknown[]) {
    return new Response(JSON.stringify(rows), { headers: { 'Content-Range': '0-' + (rows.length - 1) + '/' + rows.length } })
  }

  beforeEach(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', storage)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-test-only')
    vi.stubEnv('READER_TRANSLATIONS_ENABLED', 'true')
    vi.stubEnv('READER_SECTIONS_ENABLED', 'false')
    const root = await mkdtemp(join(tmpdir(), 'blog-reader-translations-'))
    vi.spyOn(process, 'cwd').mockReturnValue(root)
    return async () => { await rm(root, { recursive: true }) }
  })

  it('默认只读旧库字段，两种语言均可搜索中文原稿', async () => {
    vi.stubEnv('READER_TRANSLATIONS_ENABLED', undefined)
    const fetch = vi.fn().mockResolvedValueOnce(response([original]))
    vi.stubGlobal('fetch', fetch)
    const { posts, translations } = await getPosts()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('select')).not.toMatch(/translation/)
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('select')).toContain('cover_image')
    expect(posts[0].cover).toBeNull()
    expect(console.warn).not.toHaveBeenCalled()
    expect(translations).toEqual({ en: [], ja: [] })
    expect(JSON.parse(serializeSearch(posts, translations.en))).toEqual([[100012, '中文正文']])
    expect(serializeSearch(posts, translations.ja)).toBe(serializeSearch(posts))
  })

  it('同一封面只下载一次，三语共用本地大图与缩略图，且撤稿后不发布缓存', async () => {
    const row = { ...original, cover_image: source, translation_revision: 2, post_translations: [english, japanese] }
    const rows = [row, { ...row, public_id: 100013, slug: 'second' }]
    const png = await sharp({
      create: { width: 2048, height: 1024, channels: 3, background: '#ac4141' },
    }).png().toBuffer()
    const fetch = vi.fn().mockResolvedValueOnce(response(rows))
      .mockResolvedValueOnce(new Response(new Uint8Array(png)))
      .mockResolvedValueOnce(response(rows))
      .mockResolvedValueOnce(response([{ ...row, cover_image: null }]))
    vi.stubGlobal('fetch', fetch)
    const { posts, translations } = await getPosts()
    const cover = posts[0].cover!
    expect(cover).toEqual({
      width: 1920, height: 960,
      src: expect.stringMatching(/^\/media\/[a-f0-9]{32}\.webp$/),
      thumbnail: expect.stringMatching(/^\/media\/[a-f0-9]{32}\.webp$/),
    })
    expect(posts[1].cover).toEqual(cover)
    expect(translations.en[0].cover).toEqual(cover)
    expect(translations.ja[0].cover).toEqual(cover)
    expect(posts[0].created_at).toBe(original.published_at)
    expect(translations.en[0].updated_at).toBe(english.updated_at)
    expect(translations.ja[0]).toMatchObject({ updated_at: original.updated_at, excerpt: japanese.content })
    expect(JSON.stringify(posts)).not.toContain(source)
    expect(fetch).toHaveBeenCalledTimes(2)
    const output = join(process.cwd(), 'public')
    expect(await sharp(await readFile(join(output, cover.src))).metadata()).toMatchObject({ format: 'webp', width: 1920, height: 960 })
    expect(await sharp(await readFile(join(output, cover.thumbnail))).metadata()).toMatchObject({ format: 'webp', width: 176, height: 88 })
    expect((await getPosts()).posts[0].cover).toEqual(cover)
    expect(fetch).toHaveBeenCalledTimes(3)
    await getPosts()
    expect(await readdir(join(output, 'media'))).toEqual([])
  })

  it('公开栏目只读发布快照，按指定日期排序，生成照片与同源预览图', async () => {
    vi.stubEnv('READER_TRANSLATIONS_ENABLED', 'false')
    vi.stubEnv('READER_SECTIONS_ENABLED', 'true')
    const article = { ...original, cover_image: source }
    const image = { url: source, caption: '图注' }
    const published = [
      { kind: 'notes', text: '早', date: '2026-02-01', images: [image] },
      { kind: 'notes', text: '晚', date: '2026-02-03', images: [] },
      { kind: 'gallery', title: '照片', date: '2026-02-02', images: [image] },
      { kind: 'friends', title: '朋友', url: 'https://friend.invalid/', description: '小站' },
    ].map((content,i) => ({
      id:'abcd0000-0000-4000-8000-00000000000'+i, content, published_at:'2026-02-04T00:00:00Z',
    }))
    const png = await sharp({
      create: { width: 1400, height: 1750, channels: 3, background: '#ac4141' },
    }).png().toBuffer()
    const fetch = vi.fn()
      .mockResolvedValueOnce(response([article]))
      .mockResolvedValueOnce(new Response(new Uint8Array(png)))
      .mockResolvedValueOnce(response(published))
      .mockResolvedValueOnce(response([original]))
      .mockResolvedValueOnce(response([]))
    vi.stubGlobal('fetch', fetch)
    const { posts, sections } = await getPosts()
    expect(new URL(fetch.mock.calls[2][0]).pathname).toBe('/rest/v1/rpc/list_published_sections')
    expect(sections.notes.map(n => n.text)).toEqual(['晚','早'])
    expect(sections.friends[0]).toMatchObject({ title: '朋友', icon: undefined })
    const photo = sections.gallery[0].images[0]
    expect(photo.caption).toBe('图注')
    expect(sections.notes[1].images[0]).toEqual(photo)
    expect(photo.src).toBe(posts[0].cover?.src)
    expect(photo.thumbnail).not.toBe(posts[0].cover?.thumbnail)
    expect(JSON.stringify(sections)).not.toContain(source)
    const output = join(process.cwd(), 'public')
    expect(await sharp(await readFile(join(output, photo.thumbnail))).metadata())
      .toMatchObject({ format:'webp', width:720, height:900 })
    expect((await getPosts()).sections).toEqual({ notes:[], gallery:[], friends:[] })
    expect(await readdir(join(output,'media'))).toEqual([])
  })

  it('启用栏目后拒绝发布无法读取的栏目或来源不明的照片', async () => {
    vi.stubEnv('READER_TRANSLATIONS_ENABLED', 'false')
    vi.stubEnv('READER_SECTIONS_ENABLED', 'true')
    const fetch = vi.fn()
      .mockResolvedValueOnce(response([original]))
      .mockResolvedValueOnce(new Response(JSON.stringify({message:'migration missing'}), {status:404}))
      .mockResolvedValueOnce(response([original]))
      .mockResolvedValueOnce(response([{
        id:'abcd0000-0000-4000-8000-000000000001', published_at:'2026-02-04T00:00:00Z',
        content: { kind: 'gallery', title: '测试', date: '2026-02-04',
          images: [{ url:'https://untrusted.invalid/image.png', caption:'' }] },
      }]))
    vi.stubGlobal('fetch', fetch)
    await expect(getPosts()).rejects.toThrow('读取公开栏目失败')
    await expect(getPosts()).rejects.toThrow('构建栏目图片失败')
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('只允许旧封面使用已知外站图片，直接获取原图，禁止重定向和放大小图', async () => {
    const png = await sharp({
      create: { width: 48, height: 24, channels: 3, background: 'gray' },
    }).png().toBuffer()
    const fetch = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>(
      async () => new Response(new Uint8Array(png)),
    )
    vi.stubGlobal('fetch', fetch)
    const media = await createMedia(storage)
    const sources = [
      'https://github.com/user/repo/raw/main/docs/cover.png',
      'https://ts3.tc.mm.bing.net/th/id/OIP-C.example?w=160&h=100',
      'https://s2.loli.net/2024/06/18/example.png',
    ]
    for (const src of sources) {
      expect(() => imageSource(src, storage)).toThrow()
      expect(await media.localizeCover(src, 100012)).toMatchObject({ width: 48, height: 24 })
    }
    expect(fetch.mock.calls.map(([url]) => url.href)).toEqual([
      'https://raw.githubusercontent.com/user/repo/main/docs/cover.png',
      'https://ts3.tc.mm.bing.net/th/id/OIP-C.example',
      sources[2],
    ])
    expect(fetch.mock.calls.every(([, options]) => options.redirect === 'error')).toBe(true)
  })

  it('封面路径不可信、请求失败或不是图片时保留正文，不记录 URL 凭据', async () => {
    vi.stubEnv('READER_TRANSLATIONS_ENABLED', undefined)
    const rows = [
      'https://user:secret@s2.loli.net/2024/06/18/photo.png',
      'https://s2.loli.net/redirect?token=secret',
      'https://s2.loli.net.evil.test/2024/06/18/photo.png',
      'http://github.com/user/repo/raw/main/docs/cover.png',
      source,
      source + '?second',
    ].map((cover_image, i) => ({ ...original, slug: 'post-' + i, public_id: 100012 + i, cover_image }))
    const fetch = vi.fn().mockResolvedValueOnce(response(rows))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('<html>error</html>'))
    vi.stubGlobal('fetch', fetch)
    const { posts } = await getPosts()
    expect(posts).toHaveLength(rows.length)
    expect(posts.every(post => post.cover === null && post.text === '中文正文')).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(console.warn).toHaveBeenCalledTimes(rows.length)
    const warnings = JSON.stringify(vi.mocked(console.warn).mock.calls)
    expect(warnings).toContain('404')
    expect(warnings).not.toContain('secret')
    expect(await readdir(join(process.cwd(), 'public', 'media'))).toEqual([])
  })

  it('只渲染匹配原文版本的公开译文，共用图片镜像并按原文章顺序补全搜索索引', async () => {
    const extra = 'https://img.lunalbl.com/file/blog/extra.png'
    const rows = [
      {
        ...original, content: '中文正文\n\n![原图](' + source + ')', translation_revision: 2,
        post_translations: [
          { ...english, content: '## Hello\n\n[Link](/post/second)\n\n![Image](' + source + ')\n\n![More](' + extra + ')' },
          { ...japanese, source_revision: 1, content: '![过期图](https://untrusted.test/old.png)' },
        ],
      },
      { ...original, public_id: 100013, slug: 'second', content: '另一篇', translation_revision: 2, post_translations: [japanese] },
      { ...original, public_id: 100014, slug: 'third', content: '未翻译', translation_revision: 2, post_translations: [] },
    ]
    const fetch = vi.fn().mockResolvedValueOnce(response(rows))
    for (const width of [4, 8]) {
      const png = await sharp({ create: { width, height: 3, channels: 3, background: 'black' } }).png().toBuffer()
      fetch.mockResolvedValueOnce(new Response(new Uint8Array(png)))
    }
    vi.stubGlobal('fetch', fetch)
    const { posts, translations } = await getPosts()
    const request = new URL(fetch.mock.calls[0][0])
    expect(request.searchParams.get('published')).toBe('eq.true')
    expect(translations.en[0].machineTranslated).toBe(true)
    expect(translations.ja[0].machineTranslated).toBeUndefined()
    expect(posts[0].machineTranslated).toBeUndefined()
    expect(request.searchParams.get('select')).toContain('is_machine')
    expect(request.searchParams.get('select')).toMatch(/translation_revision,post_translations\(/)
    expect(request.searchParams.get('select')).not.toContain('draft')
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(posts.map(p => p.title)).toEqual(['中文标题', '中文标题', '中文标题'])
    expect(translations.en).toHaveLength(1)
    expect(translations.ja).toHaveLength(1)
    const [translated] = translations.en
    expect(translated).toMatchObject({
      public_id: original.public_id, slug: original.slug, created_at: original.published_at,
      updated_at: english.updated_at, tags: [original.post_tags[0].tag], featured: true,
      title: 'Hello', excerpt: 'English', headings: [{ id: 'hello', text: 'Hello', depth: 2 }],
    })
    expect(translated.html).toContain('href="/post/100013"')
    expect(translated.html).not.toContain('lunalbl.com')
    expect(translated.html.match(/src="\/media\//g)).toHaveLength(2)
    expect(await readdir(join(process.cwd(), 'public', 'media'))).toHaveLength(2)
    expect(translations.ja[0].public_id).toBe(100013)
    expect(JSON.parse(serializeSearch(posts, translations.en))).toEqual([
      [100012, 'Hello Link'], [100013, '另一篇'], [100014, '未翻译'],
    ])
    expect(JSON.parse(serializeSearch(posts, translations.ja))).toEqual([
      [100012, '中文正文'], [100013, '日本語の本文'], [100014, '未翻译'],
    ])
  })

  it('启用翻译后缺表、缺列或关系查询失败均中止构建', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'missing post_translations' }), { status: 400 }))
      .mockResolvedValueOnce(response([original])))
    await expect(getPosts()).rejects.toThrow(/missing post_translations/)
    await expect(getPosts()).rejects.toThrow(/translation_revision/)
  })
})

describe('公开内容构建', () => {
  it('保留重复标题锚点、表格、高亮和插图，清理原始 HTML，解析旧域名文章链接', async () => {
    const article = await renderMarkdown([
      '![图](' + source + ')## 第一节',
      '## 第一节',
      '',
      '<picture><source srcset="https://external.test/tracker.jpg"><img src="' + source + '" onerror="alert(1)"></picture>',
      '',
      '<script>alert(1)</script>',
      '',
      '[旧文章](https://www.lunalbl.com/post/old-post#example)',
      '',
      '|示例|结果|',
      '|---|---|',
      '|甲|乙|',
      '',
      '```typescript',
      'const answer = 42',
      '```',
    ].join('\n'), new Map([['old-post', 100013]]), async () => ({
      src: '/media/example.webp', width: 120, height: 60,
    }))
    expect(article.headings.map(h => h.id)).toEqual(['第一节', '第一节-1'])
    expect(article.html).toContain('href="/post/100013#example"')
    expect(article.html).toContain('<div class="table-scroll" tabindex="0"><table>')
    expect(article.html).toContain('hljs-keyword')
    expect(article.html).toContain('width="120" height="60" loading="lazy"')
    expect(article.html).not.toMatch(/onerror|script>|srcset|external\.test|lunalbl\.com/)
    expect(article.text).toContain('const answer = 42')
  })

  it('仅允许自有图床和公开文章存储，切换域名时保留文件路径', async () => {
    vi.stubEnv('NEXT_PUBLIC_IMGBED_ORIGIN', 'https://img.suzijay.com')
    vi.resetModules()
    const { imageSource } = await import('../src/lib/images.ts')
    expect(imageSource(source, storage).href).toBe('https://img.suzijay.com/file/blog/diagram.png')
    for (const value of [
      'http://img.lunalbl.com/file/photo.jpg',
      'https://img.lunalbl.com.evil.test/file/photo.jpg',
      'https://user@img.lunalbl.com/file/photo.jpg',
      'https://img.lunalbl.com/file/../admin',
      storage + '/storage/v1/object/public/avatars/photo.jpg',
      'https://other.supabase.co/storage/v1/object/public/blog-images/screenshot.png',
    ]) {
      expect(() => imageSource(value, storage)).toThrow()
    }
  })

  it('更新文章时复用缓存，撤稿后不再发布缓存中的图片', async () => {
    const root = await mkdtemp(join(tmpdir(), 'blog-reader-test-'))
    try {
      vi.spyOn(process, 'cwd').mockReturnValue(root)
      const bytes = await sharp({
        create: { width: 4, height: 3, channels: 3, background: 'black' },
      }).png().toBuffer()
      const fetch = vi.fn(async () => new Response(new Uint8Array(bytes)))
      vi.stubGlobal('fetch', fetch)
      const first = await createMedia(storage)
      const image = await first.localize(source)
      await first.publish()
      expect(image).toMatchObject({ width: 4, height: 3 })
      expect(image.src).toMatch(/^\/media\/[a-f0-9]+\.webp$/)
      const second = await createMedia(storage)
      expect(await second.localize(source)).toEqual(image)
      expect(fetch).toHaveBeenCalledTimes(1)
      const empty = await createMedia(storage)
      await empty.publish()
      expect(await readdir(join(root, 'public', 'media'))).toEqual([])
    } finally {
      await rm(root, { recursive: true })
    }
  })

  it('空数据或意外返回草稿时中止，不生成空站或未公开内容', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', storage)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-test-only')
    const fetch = vi.fn().mockResolvedValueOnce(
      new Response('[]', { headers: { 'Content-Range': '*/0' } }),
    ).mockResolvedValueOnce(new Response(JSON.stringify([{
      public_id: 100012, slug: 'draft', title: '草稿', content: '私人内容', excerpt: null, cover_image: null,
      featured: false, published: false, post_tags: [],
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    }]), { headers: { 'Content-Range': '0-0/1' } }))
    vi.stubGlobal('fetch', fetch)
    await expect(getPosts()).rejects.toThrow(/公开文章为空/)
    await expect(getPosts()).rejects.toThrow(/published/)
  })
})
