import { z } from 'zod'
import { createPublicClient } from '../../../src/lib/supabase/public.ts'
import { createMedia } from './images.ts'
import { createFavicons } from './favicons.ts'
import { renderMarkdown } from './markdown.ts'
import { readSections } from './sections.ts'

export interface ReaderPost {
  public_id: number
  slug: string
  title: string
  excerpt: string
  cover: { src: string; thumbnail: string; width: number; height: number } | null
  created_at: string
  updated_at: string
  featured: boolean
  archived?: boolean
  machineTranslated?: boolean
  tags: { name: string; slug: string }[]
  html: string
  headings: { id: string; text: string; depth: number }[]
  text: string
}

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const publishedRow = z.object({
  public_id: z.int().min(100000).max(2147483647),
  slug,
  title: z.string().min(1),
  content: z.string(),
  excerpt: z.string().nullable(),
  cover_image: z.string().trim().nullable(),
  published: z.literal(true),
  featured: z.boolean(),
  archived: z.boolean().optional(),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  post_tags: z.array(z.object({ tag: z.object({ name: z.string().min(1), slug }) })),
})

const translatedRow = publishedRow.extend({
  translation_revision: z.int().positive(),
  post_translations: z.array(z.object({
    locale: z.enum(['en', 'ja']),
    source_revision: z.int().positive(),
    is_machine: z.boolean(),
    title: z.string().min(1),
    excerpt: z.string(),
    content: z.string().min(1),
  })),
})

type PublishedRow = z.infer<typeof publishedRow>
type TranslatedRow = z.infer<typeof translatedRow>
type TranslationLocale = TranslatedRow['post_translations'][number]['locale']

async function loadPublished() {
  const client = createPublicClient()
  const rows: (PublishedRow | TranslatedRow)[] = []
  const enabled = process.env.READER_TRANSLATIONS_ENABLED === 'true'
  const columns = 'public_id, slug, title, content, excerpt, cover_image, published, featured, created_at, updated_at, post_tags(tag:tags(name, slug))'
  // 同一次查询读取原稿及公开译文。未开启翻译时，旧数据库不需要任何新列或关系。
  const select = enabled
    ? columns + ', translation_revision, post_translations(locale, source_revision, is_machine, title, excerpt, content)'
    : columns
  const schema = enabled ? translatedRow.array() : publishedRow.array()
  let withArchives = true
  const limit = 200
  while (true) {
    const { data, error, count } = await client
      .from('posts')
      .select(withArchives ? select + ', archived' : select, { count: 'exact' })
      .eq('published', true)
      .order('created_at', { ascending: false })
      .order('public_id', { ascending: false })
      .range(rows.length, rows.length + limit - 1)
    if (!rows.length && withArchives && error?.code === '42703' && /\barchived\b/i.test(error.message)) {
      withArchives = false
      continue
    }
    if (error) throw new Error('读取公开文章失败：' + error.message)
    if (!count || !data.length) throw new Error('公开文章为空或分页不完整，已中止构建')
    rows.push(...schema.parse(data))
    if (rows.length === count) return rows
    if (rows.length > count) throw new Error('公开文章数在读取期间发生变化，请重新构建')
  }
}

export async function getPosts(collectSource = false) {
  const imagePaths = new Map<string, string>()
  const rows = await loadPublished()
  const paths = new Map<string, number>()
  for (const row of rows) {
    const id = String(row.public_id)
    if (paths.has(id) || paths.has(row.slug)) throw new Error('公开文章地址重复：' + id)
    paths.set(id, row.public_id)
    paths.set(row.slug, row.public_id)
  }

  const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
  const media = await createMedia(origin)
  const favicons = await createFavicons()
  const posts: ReaderPost[] = []
  const translations: Record<TranslationLocale, ReaderPost[]> = { en: [], ja: [] }

  async function render(row: PublishedRow, copy: Pick<PublishedRow, 'title' | 'excerpt' | 'content'>, cover: ReaderPost['cover']): Promise<ReaderPost> {
    const body = await renderMarkdown(copy.content, paths, async src => {
      const image = await media.localize(src)
      if (collectSource) imagePaths.set(src, image.src)
      return image
    }, favicons.localize)
    return {
      public_id: row.public_id,
      title: copy.title,
      slug: row.slug,
      excerpt: copy.excerpt ?? body.text.slice(0, 150),
      cover,
      created_at: row.created_at,
      updated_at: row.updated_at,
      featured: row.featured,
      archived: row.archived ?? false,
      tags: row.post_tags.map(({ tag }) => tag),
      ...body,
    }
  }

  for (let start = 0; start < rows.length; start += 4) {
    const group = rows.slice(start, start + 4)
    const pages = await Promise.all(group.map(async row => {
      try {
        const cover = await media.localizeCover(row.cover_image, row.public_id)
        const post = await render(row, row, cover)
        const variants = []
        if ('post_translations' in row) {
          for (const copy of row.post_translations) {
            if (copy.source_revision !== row.translation_revision) continue
            const translated = await render(row, copy, cover)
            if (copy.is_machine) translated.machineTranslated = true
            variants.push({ locale: copy.locale, post: translated })
          }
        }
        return { post, variants }
      } catch (error) {
        throw new Error('构建文章 ' + row.public_id + ' 失败', { cause: error })
      }
    }))
    for (const { post, variants } of pages) {
      posts.push(post)
      for (const variant of variants) translations[variant.locale].push(variant.post)
    }
  }
  const sections = await readSections(media, favicons)
  await media.publish()
  await favicons.publish()
  // Only the explicit loopback preview needs editable, public Markdown.
  const source = collectSource ? {
    posts: rows.map(({ public_id, content }) => ({ public_id, content })),
    images: Object.fromEntries(imagePaths),
  } : undefined
  return { posts, translations, sections, source }
}

export function serializeSearch(posts: ReaderPost[], translations: ReaderPost[] = []) {
  const translated = new Map(translations.map(post => [post.public_id, post.text]))
  return JSON.stringify(posts.filter(post => !post.archived).map(({ public_id, text }) => [
    public_id, translated.get(public_id) ?? text,
  ]))
}
