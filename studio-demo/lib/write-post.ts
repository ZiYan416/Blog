import { randomUUID } from "node:crypto"
import { existsSync } from "node:fs"
import { resolve } from "node:path"
import type { z } from "zod"
import type { postPayloadSchema } from "@/lib/validation"
import { generatePostSlug } from "@/server/slug"
import { getPostExcerpt, manualExcerpt } from "@/features/posts/reading"
import { renderMarkdown } from "../../reader/src/lib/markdown"
import { commit, picture, publicDir, readStore, type DemoPost, type DemoStore } from "./store"

function problem(error: string, status = 400) { return Response.json({ error }, { status }) }

export async function writeLocalPost(
  db: DemoStore, old: DemoPost | undefined, input: z.output<typeof postPayloadSchema>, reviewId?: string,
) {
  const slug = generatePostSlug(input.slug || input.title)
  if (!slug) return problem("标题无法生成有效链接。")
  if (db.posts.some(item => item !== old && item.snapshot.slug === slug)) return problem("文章链接已存在。", 409)
  const tags = input.tags.map(name => ({ name, slug: generatePostSlug(name) }))
  if (tags.some(tag => !tag.slug)) return problem("请使用能生成链接的标签。")
  const now = new Date().toISOString()
  const post: DemoPost = {
    id: old?.id ?? randomUUID(),
    public_id: old?.public_id ?? Math.max(100000, ...db.posts.map(item => item.public_id)) + 1,
    created_at: old?.created_at ?? now, updated_at: now, published: null,
    snapshot: { title: input.title, content: input.content, excerpt: manualExcerpt(input.content, input.excerpt),
      coverImage: input.cover_image ?? "", tags: input.tags, slug },
  }
  if (!input.published && (old?.published?.archived || old?.archivedOnWithdrawal)) post.archivedOnWithdrawal = true
  if (input.published) {
    const paths = new Map<string, number>()
    for (const item of [post, ...db.posts.filter(p => p.published && p !== old)]) {
      paths.set(String(item.public_id), item.public_id)
      paths.set(item.snapshot.slug, item.public_id)
    }
    try {
      const body = await renderMarkdown(input.content, paths, async src => {
        const { width, height } = picture(db, src)
        return { src, width, height }
      }, async hostname => {
        if (!/^[a-z0-9.-]+$/.test(hostname)) return
        const icon = "link-icons/" + hostname + ".png"
        if (existsSync(resolve(publicDir, icon))) return "/" + icon
      })
      const cover = input.cover_image ? picture(db, input.cover_image) : null
      post.published = {
        public_id: post.public_id, title: input.title, slug, tags, cover,
        archived: old?.published?.archived ?? old?.archivedOnWithdrawal ?? false,
        featured: old?.published?.featured ?? false, created_at: old?.published?.created_at ?? now, updated_at: now,
        excerpt: input.excerpt || getPostExcerpt(input.content), ...body,
      }
    } catch (error) {
      return problem(error instanceof Error ? error.message : "无法渲染文章。")
    }
  }
  db.posts = [post, ...db.posts.filter(item => item !== old)]
  for (const locale of ["en", "ja"] as const) {
    db.translations[locale] = db.translations[locale].filter(entry => entry.public_id !== post.public_id)
  }
  if (reviewId) {
    const outcomes = db.reviewOutcomes ??= {}
    outcomes[reviewId] = { status: "published", at: now, publicId: post.public_id }
  }
  if (readStore().revision !== db.revision) return problem("内容已在别处更新，请刷新后重新核对。", 409)
  commit(db, !!old?.published || input.published)
  return Response.json({ post: { id: post.id, public_id: post.public_id, published: input.published, slug } })
}
