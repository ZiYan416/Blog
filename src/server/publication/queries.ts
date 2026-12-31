import "server-only"

import { unstable_cache } from "next/cache"
import { z } from "zod"
import { normalizeMarkdownBlockBoundaries } from "@/features/posts/markdown-normalization"
import { readingText } from "@/features/posts/reading"
import { articleDates, publicCard, translatedRow } from "@/features/reader/records"
import { defaultSiteSettings, siteSettings, type Language } from "@/features/studio/settings"
import { translationsEnabled } from "@/features/translations/config"
import { IMGBED_ORIGIN } from "@/lib/image-hosts"
import { createPublicClient } from "@/lib/supabase/public"
import { readSections } from "../../../reader/src/lib/sections"
import { photo, siteIcon, type MediaIndex } from "./media"

const pageSize = 200
const fields = "public_id,slug,title,excerpt,cover_image,published,featured,archived,created_at,published_at,updated_at,post_tags(tag:tags(name,slug)),translation_revision"
const translationFields = "locale,source_revision,is_machine,title,excerpt,updated_at"
function columns(body: boolean) {
  const extra = body ? ",content" : ""
  return fields + extra + (translationsEnabled() ? ",post_translations(" + translationFields + extra + ")" : "")
}

function withTranslations<T>(rows: T[], enabled = translationsEnabled()) {
  return enabled ? rows : rows.map(row => ({ ...row, post_translations: [] }))
}

// Anonymous PostgREST client only. RLS filters unpublished translations and
// the revision check also hides a translation after the source has changed.
export const publicCatalog = unstable_cache(async () => {
  const db = createPublicClient()
  const cards: z.infer<typeof publicCard>[] = []
  while (true) {
    const { data, error, count } = await db.from("posts")
      .select(columns(false), { count: "exact" })
      .eq("published", true)
      .order("published_at", { ascending: false, nullsFirst: false }).order("public_id", { ascending: false })
      .range(cards.length, cards.length + pageSize - 1)
    if (error) throw new Error("读取文章目录失败 " + error.code)
    cards.push(...publicCard.array().parse(withTranslations(data)))
    if (cards.length === count) break
    if (!data.length || count === null || cards.length > count) throw new Error("文章目录分页不完整")
  }
  const images: MediaIndex = {}
  const posts = cards.map(row => ({
    public_id: row.public_id, slug: row.slug, title: row.title,
    excerpt: row.excerpt ?? "", ...articleDates(row),
    featured: row.featured, archived: row.archived, tags: row.post_tags.map(item => item.tag),
    cover: row.cover_image ? photo(images, row.cover_image, true) : null,
  }))
  const copies = (locale: "en" | "ja") => cards.flatMap((row, index) => {
    const variant = row.post_translations.find(t => t.locale === locale && t.source_revision === row.translation_revision)
    return variant ? [{
      ...posts[index], ...articleDates(row, variant), title: variant.title, excerpt: variant.excerpt, machineTranslated: variant.is_machine,
    }] : []
  })
  return { posts, images, translations: { en: copies("en"), ja: copies("ja") } }
}, ["reader-catalog-v2"], { tags: ["posts"], revalidate: 30 })

// Always verify visibility at origin on an article request. A missing body
// or a failed read must never fall back to an old HTML file.
export async function publicArticle(id: number) {
  const { data, error } = await createPublicClient().from("posts").select(columns(true))
    .eq("published", true).eq("public_id", id).maybeSingle()
  if (error) throw new Error("读取文章失败 " + error.code)
  return data ? translatedRow.parse(withTranslations([data])[0]) : null
}

export const publicSettings = unstable_cache(async () => {
  if (process.env.READER_SECTIONS_ENABLED !== "true") return defaultSiteSettings(IMGBED_ORIGIN)
  const { data, error } = await createPublicClient().rpc("read_published_settings")
  if (error) throw new Error("读取站点设置失败 " + error.code)
  return data === null ? defaultSiteSettings(IMGBED_ORIGIN) : siteSettings.parse(data)
}, ["reader-settings-v1"], { tags: ["settings"], revalidate: 30 })

export const publicSections = unstable_cache(async () => {
  const images: MediaIndex = {}
  const sections = await readSections({ localizePhoto: async src => photo(images, src) }, { localize: siteIcon })
  return { sections, images }
}, ["reader-sections-v1"], { tags: ["sections"], revalidate: 30 })

const searchRow = translatedRow.pick({ public_id: true, content: true, translation_revision: true }).extend({
  post_translations: z.array(translatedRow.shape.post_translations.element.pick({ locale: true, source_revision: true, content: true })),
})

export const searchIndex = unstable_cache(async (locale: Language) => {
  const db = createPublicClient()
  const fields = "public_id,content,translation_revision"
  const localized = translationsEnabled() && locale !== "zh"
  const select = fields + (localized ? ",post_translations(locale,source_revision,content)" : "")
  const results: [number, string][] = []
  while (true) {
    const { data, error, count } = await db.from("posts").select(select, { count: "exact" })
      .eq("published", true).eq("archived", false).order("public_id")
      .range(results.length, results.length + pageSize - 1)
    if (error) throw new Error("读取搜索索引失败 " + error.code)
    for (const row of searchRow.array().parse(withTranslations(data, localized))) {
      const copy = row.post_translations.find(t => t.locale === locale && t.source_revision === row.translation_revision)
      results.push([row.public_id, readingText(normalizeMarkdownBlockBoundaries(copy?.content ?? row.content))])
    }
    if (results.length === count) return results
    if (!data.length || count === null || results.length > count) throw new Error("搜索索引分页不完整")
  }
}, ["reader-search-v1"], { tags: ["posts"], revalidate: 30 })
