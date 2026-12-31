import "server-only"

import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { unstable_cache } from "next/cache"
import type { Publication, ReaderPost } from "@/features/reader/publication"
import { articleDates } from "@/features/reader/records"
import { getPostExcerpt } from "@/features/posts/reading"
import type { Language } from "@/features/studio/settings"
import { IMGBED_ORIGIN } from "@/lib/image-hosts"
import { readerOrigin } from "@/lib/reader-url"
import { siteConfig } from "@/lib/site-config"
import { renderMarkdown } from "../../../reader/src/lib/markdown"
import { mediaPath, serveImage, siteIcon, type MediaIndex } from "./media"
import { publicArticle, publicCatalog, publicSections, publicSettings, searchIndex } from "./queries"

type Renderer = { render: (path: string, publication: Publication) => Promise<Response> }
const entry = pathToFileURL(join(process.cwd(), "reader/.cache/runtime/server/entry.mjs")).href

function language(key?: string): Language {
  return key === "en" || key === "ja" ? key : "zh"
}

async function articleBody(id: number, locale: Language, cards = publicCatalog()) {
  const [row, catalog] = await Promise.all([publicArticle(id), cards])
  if (!row) return null
  const copy = row.post_translations.find(t => t.locale === locale && t.source_revision === row.translation_revision)
  const paths = new Map<string, number>()
  for (const post of catalog.posts) {
    paths.set(String(post.public_id), post.public_id)
    paths.set(post.slug, post.public_id)
  }
  const images: MediaIndex = {}
  const body = await renderMarkdown(copy?.content ?? row.content, paths, async src => ({
    src: mediaPath(images, "body/" + locale + "/" + id, src),
  }), siteIcon)
  const article: ReaderPost = {
    ...body,
    public_id: id, slug: row.slug, title: copy?.title ?? row.title,
    excerpt: (copy ?? row).excerpt?.trim() || getPostExcerpt(copy?.content ?? row.content),
    ...articleDates(row, copy), machineTranslated: copy?.is_machine,
    archived: row.archived, featured: row.featured, tags: row.post_tags.map(item => item.tag),
    cover: catalog.posts.find(post => post.public_id === id)?.cover ?? null,
  }
  return { article, images, translated: Boolean(copy) }
}

// Multiple inline images share the published post's source map, not its HTML.
const articleImages = unstable_cache(async (id: number, locale: Language) =>
  (await articleBody(id, locale))?.images ?? {}, ["reader-images-v1"], { tags: ["posts"], revalidate: 60 })

async function imageResponse(path: string) {
  if (/^\/_media\/(cover|thumb)\/[a-f0-9]{32}$/.test(path)) return serveImage((await publicCatalog()).images, path)
  if (/^\/_media\/(photo|preview)\/[a-f0-9]{32}$/.test(path)) return serveImage((await publicSections()).images, path)
  const body = /^\/_media\/body\/(zh|en|ja)\/([1-9]\d{5,9})\/[a-f0-9]{32}$/.exec(path)
  if (body && (await publicCatalog()).posts.some(post => post.public_id === Number(body[2]))) {
    return serveImage(await articleImages(Number(body[2]), language(body[1])), path)
  }
  return new Response(null, { status: 404 })
}

export async function readPage(path: string) {
  if (path.startsWith("/_media/")) return imageResponse(path)
  const search = /^\/search-index\/(zh|en|ja)\.json$/.exec(path)
  if (search) return Response.json(await searchIndex(language(search[1])))

  const site = readerOrigin(process.env.NEXT_PUBLIC_READER_URL || "http://localhost:4321")
  const classic = readerOrigin(siteConfig.url.origin)
  const section = /^\/(?:(?:en|ja)\/)?(notes|gallery|friends)\/?$/.test(path) || path === "/sitemap.xml"
  const detail = /^\/(?:(en|ja)\/)?post\/([1-9]\d{5,9})\/?$/.exec(path)
  const locale = language(detail?.[1])
  const cards = publicCatalog()
  const [catalog, settings, collections, renderer, result] = await Promise.all([
    cards, publicSettings(), section ? publicSections() : null,
    import(/* webpackIgnore: true */ entry) as Promise<Renderer>,
    detail ? articleBody(Number(detail[2]), locale, cards) : null,
  ])
  // Only mutate per-request arrays. Cached cards and language variants are shared.
  const publication: Publication = {
    config: {
      site, classic, settings, imageHost: IMGBED_ORIGIN, views: process.env.READER_RECORD_VIEWS === "true",
      enabled: process.env.READER_SECTIONS_ENABLED === "true", preview: false, studio: "",
      fonts: ["/fonts/navigation.woff2", "/fonts/reading.woff2"],
      search: "/search-index/zh.json", searches: { en: "/search-index/en.json", ja: "/search-index/ja.json" },
    },
    posts: [...catalog.posts],
    translations: { en: [...catalog.translations.en], ja: [...catalog.translations.ja] },
    sections: collections?.sections ?? { notes: [], gallery: [], friends: [] },
  }
  if (detail) {
    const id = Number(detail[2])
    const index = publication.posts.findIndex(post => post.public_id === id)
    if (index >= 0) {
      if (!result) publication.posts.splice(index, 1)
      else {
        if (locale !== "zh") {
          publication.translations[locale] = publication.translations[locale].filter(post => post.public_id !== id)
          if (result.translated) publication.translations[locale].push(result.article)
        }
        if (!result.translated) publication.posts[index] = result.article
      }
    }
  }
  return renderer.render(path, publication)
}
