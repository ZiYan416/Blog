import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs"
import { resolve } from "node:path"
import { z } from "zod"
import { type EditablePost, versionTag } from "@/features/posts/publication"
import type { PostAutosaveSnapshot } from "@/features/posts/autosave-model"
import { postPayloadSchema } from "@/lib/validation"
import { localPicture } from "@/features/sections/model"
import { renderMarkdown } from "../../reader/src/lib/markdown"
import { folder, picture, publicDir, writeAtomic, type DemoStore } from "./store"

const directory = resolve(folder, "reviews")
export const reviewId = z.string().regex(/^[a-f0-9]{64}$/)
export const postNumber = z.int().min(100000).max(2147483647)
export const submission = z.strictObject({
  publicId: postNumber.optional().describe("修改时填写公开编号，新文章省略"),
  version: z.string().min(1).max(128).optional().describe("修订必须原样带回 read_post 返回的 version"),
  title: postPayloadSchema.shape.title,
  content: postPayloadSchema.shape.content.describe("完整 Markdown。图片只可使用本站已公开的 /media/ 路径"),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().describe("不填则沿用原标签"),
  summary: z.string().trim().min(1).max(300).describe("简短说明文章主题或本次变更，供作者审核"),
})

export type Review = {
  submitted: string
  summary: string
  original?: EditablePost
  draft: PostAutosaveSnapshot
}
export type ReviewListItem = {
  id: string
  title: string
  submitted: string
  summary: string
  originalId?: number
  stale: boolean
  outcome?: NonNullable<DemoStore["reviewOutcomes"]>[string]
}

export class SubmissionError extends Error {}

export function publicPost(db: DemoStore, id: number) {
  const post = db.posts.find(p => p.published && p.public_id === id)
  if (!post) throw new SubmissionError("找不到这篇公开文章。")
  return post
}

function fingerprint(raw: string) {
  return createHash("sha256").update(raw).digest("hex")
}

export async function submitReview(db: DemoStore, input: z.infer<typeof submission>) {
  const post = input.publicId && publicPost(db, input.publicId)
  if (post ? input.version !== versionTag(post) : input.version !== undefined) {
    throw new SubmissionError("原文版本不匹配。修改文章请重新读取，写新稿请省略文章编号和版本。")
  }
  const original = post ? {
    id: post.id, public_id: post.public_id, created_at: post.created_at, updated_at: post.updated_at,
    published: true, snapshot: post.snapshot,
  } : undefined
  const draft: PostAutosaveSnapshot = {
    title: input.title, content: input.content,
    excerpt: original?.snapshot.excerpt,
    tags: [...new Set(input.tags ?? original?.snapshot.tags ?? [])],
    slug: original?.snapshot.slug ?? "", coverImage: original?.snapshot.coverImage ?? "",
  }
  // Reuse the reader's Markdown parser. Never download or reveal the presence of private uploads.
  await renderMarkdown(draft.content, new Map(), async src => {
    if (!localPicture.safeParse(src).success || !existsSync(resolve(publicDir, "." + src))) {
      throw new SubmissionError("稿件含外部或未公开图片，请只保留已公开的本站配图。")
    }
    const { width, height } = picture(db, src)
    return { src, width, height }
  })
  const review: Review = { submitted: new Date().toISOString(), summary: input.summary, original, draft }
  const raw = JSON.stringify(review)
  const id = fingerprint(raw)
  mkdirSync(directory, { recursive: true })
  writeAtomic(resolve(directory, id + ".json"), raw)
  return id
}

export function loadReview(id: string): Review | null {
  if (!reviewId.safeParse(id).success) return null
  const path = resolve(directory, id + ".json")
  if (!existsSync(path)) return null
  const raw = readFileSync(path, "utf8")
  if (id !== fingerprint(raw)) throw new SubmissionError("送审内容已改变，请重新提交。")
  return JSON.parse(raw)
}

export function isOutdated(db: DemoStore, review: Review) {
  const base = review.original
  return !!base && !db.posts.some(post => post.published && post.id === base.id &&
    post.public_id === base.public_id && post.updated_at === base.updated_at)
}

export function reviewIds() {
  return existsSync(directory)
    ? readdirSync(directory).filter(name => /^[a-f0-9]{64}\.json$/.test(name)).map(name => name.slice(0, -5))
    : []
}

export function listReviews(db: DemoStore): ReviewListItem[] {
  return reviewIds().map(id => {
    const review = loadReview(id)!
    const outcome = db.reviewOutcomes?.[id]
    return {
      id, title: review.draft.title, submitted: review.submitted, summary: review.summary,
      originalId: review.original?.public_id, stale: !outcome && isOutdated(db, review), outcome,
    }
  }).sort((a,b) => b.submitted.localeCompare(a.submitted))
}
