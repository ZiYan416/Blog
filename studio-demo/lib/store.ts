import { createHash, randomUUID } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import type { PostAutosaveRecord, PostAutosaveSnapshot } from "../../src/features/posts/autosave-model"
import { localPicture, type SectionRow } from "../../src/features/sections/model"
import type { SettingsRow, SiteSettings } from "../../src/features/studio/settings"
import type { ManagedUser } from "../../src/lib/admin-data"
import type { ReaderPost } from "../../reader/src/lib/content"
import type { Sections } from "../../reader/src/lib/sections"
import { reader, studio } from "./origins"

export const folder = resolve(process.env.BLOG_STUDIO_VERIFY === "1" ? ".local/verify" : ".local")
export const file = resolve(folder, "store.json")
export const output = resolve(process.env.BLOG_STUDIO_VERIFY === "1" ? "../reader/.cache/studio-verify" : "../reader/.cache/studio")
export const publicDir = resolve(output, "public")

export type DemoPost = {
  id: string
  public_id: number
  updated_at: string
  created_at: string
  snapshot: PostAutosaveSnapshot
  published: ReaderPost | null
  archivedOnWithdrawal?: boolean
}
export type DemoComment = {
  id: string
  user_id?: string
  content: string
  post_id: string | null
  parent_id: string | null
  approved: boolean
  created_at: string
}
export type DemoStore = {
  revision: number
  posts: DemoPost[]
  autosaves: PostAutosaveRecord[]
  reviewOutcomes?: Record<string,
    | { status: "published"; at: string; publicId: number }
    | { status: "returned"; at: string }
  >
  comments: DemoComment[]
  accounts?: Omit<ManagedUser, "comment_count">[]
  sections: SectionRow[]
  samples: string[]
  defaults: SiteSettings
  settings: SettingsRow | null
  fonts: string[]
  imageHost: string
  translations: Record<"en" | "ja", ReaderPost[]>
  pictures: Record<string, NonNullable<ReaderPost["cover"]>>
}

export function readStore(): DemoStore {
  return JSON.parse(readFileSync(file, "utf8"))
}

export function writeAtomic(path: string, value: string) {
  const next = path + "." + randomUUID() + ".tmp"
  writeFileSync(next, value)
  renameSync(next, path)
}

export function imageFile(src: string) {
  if (!localPicture.safeParse(src).success) throw new Error("图片地址无效。")
  return resolve(folder, "." + src)
}

export function picture(store: DemoStore, src: string) {
  if (!Object.hasOwn(store.pictures, src)) throw new Error("请先上传这张图片，再发布。")
  return store.pictures[src]
}

function publicCollections(store: DemoStore, posts: ReaderPost[]) {
  const sections: Sections = { notes: [], gallery: [], friends: [] }
  for (const row of store.sections) {
    const entry = row.published
    if (!entry) continue
    const id = row.id
    const sample = store.samples.includes(id)
    if (entry.kind === "friends") {
      sections.friends.push({
        id, sample, title: entry.title, description: entry.description, url: entry.url,
        ...(entry.url === store.defaults.links.home ? { icon: "/suzi-jay.svg" } : {}),
      })
      continue
    }
    const images = entry.images.map(({ url, caption }) => {
      const post = sample ? posts.find(article => article.cover?.src === url)?.public_id : undefined
      return { ...picture(store, url), caption, post }
    })
    const date = entry.date
    if (entry.kind === "gallery") sections.gallery.push({ id, sample, title: entry.title, date, images })
    else {
      const post = sample ? posts.find(article => article.excerpt.trim().startsWith(entry.text))?.public_id : undefined
      sections.notes.push({ id, sample, text: entry.text, date, images, post })
    }
  }
  for (const list of [sections.notes, sections.gallery]) list.sort((a, b) => b.date.localeCompare(a.date))
  return sections
}

// Emit only the last published snapshot. Revisions, private uploads and pending messages stay in .local.
export function publish(store: DemoStore) {
  const posts = store.posts.flatMap(item => item.published ? [item.published] : [])
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  const sections = publicCollections(store, posts)
  const translations = store.translations
  const searchIndex = (versions: ReaderPost[]) => {
    const index = new Map(versions.map(post => [post.public_id, post.text]))
    const raw = JSON.stringify(posts.filter(post => !post.archived).map(post => [post.public_id, index.get(post.public_id) ?? post.text]))
    const hash = createHash("sha256").update(raw).digest("hex").slice(0, 16)
    const name = "search-" + hash + ".json"
    if (!existsSync(resolve(publicDir, name))) writeAtomic(resolve(publicDir, name), raw)
    return "/" + name
  }
  const config = {
    site: reader, classic: studio, studio, imageHost: store.imageHost, views: false,
    enabled: false, preview: true, fonts: store.fonts, settings: store.settings?.published ?? store.defaults,
    search: searchIndex([]), searches: { en: searchIndex(translations.en), ja: searchIndex(translations.ja) },
  }
  const snapshot = JSON.stringify({ config, posts, sections, translations })
  mkdirSync(resolve(publicDir, "media"), { recursive: true })
  const files = new Set(snapshot.match(/\/media\/[0-9a-f]{32}\.(?:gif|webp)/g))
  for (const src of files) {
    const destination = resolve(publicDir, "." + src)
    if (!existsSync(destination) && existsSync(imageFile(src))) copyFileSync(imageFile(src), destination)
  }
  writeAtomic(resolve(output, "publication.json"), snapshot)

  // Retire stale public indices and copies, keeping the originals in the private workspace.
  const current = new Set([config.search, config.searches.en, config.searches.ja])
  for (const name of readdirSync(publicDir)) {
    if (/^search-[0-9a-f]{16}\.json$/.test(name) && !current.has("/" + name)) unlinkSync(resolve(publicDir, name))
  }
  const media = resolve(publicDir, "media")
  for (const name of readdirSync(media)) {
    const src = "/media/" + name
    if (localPicture.safeParse(src).success && !files.has(src)) unlinkSync(resolve(media, name))
  }
}

export function commit(data: DemoStore, refresh = false) {
  // Some requests await Markdown or image processing. Do not overwrite a newer write.
  if (readStore().revision !== data.revision) throw new Error("内容已在别处更新，请刷新后重试。")
  data.revision++
  writeAtomic(file, JSON.stringify(data))
  if (refresh) publish(data)
}
