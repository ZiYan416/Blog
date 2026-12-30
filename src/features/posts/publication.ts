import { autoClassifyTags, getPostExcerpt } from "@/lib/markdown"
import type { PostAutosaveSnapshot } from "./autosave-model"

export type EditablePost = {
  id: string
  public_id: number
  created_at: string
  updated_at: string
  published: boolean
  snapshot: PostAutosaveSnapshot
}

export type PostIntent = "revision" | "draft" | "publish" | "withdraw"

export function versionTag(post: Pick<EditablePost, "id" | "updated_at">) {
  return '"' + post.id + ":" + post.updated_at + '"'
}

export function writeConflict(post: Pick<EditablePost, "id" | "updated_at" | "published">, headers: Headers, publish: boolean, withdraw: boolean) {
  if (post.published && !publish && !withdraw) {
    return { status: 409, error: "文章仍在公开。保存修订请使用草稿，撤下请单独确认。" }
  }
  const version = headers.get("If-Match")
  if (!version) return { status: 428, error: "缺少文章版本，请重新打开编辑器。" }
  if (version !== versionTag(post)) return { status: 409, error: "文章已在其他页面更新，请保留改动并重新对照最新版本。" }
}

export function prepareArticle(snapshot: PostAutosaveSnapshot, availableTags: string[]) {
  return {
    title: snapshot.title.trim(),
    slug: snapshot.slug.trim(),
    content: snapshot.content.trim(),
    coverImage: snapshot.coverImage.trim(),
    tags: snapshot.tags.length ? [...snapshot.tags] : autoClassifyTags(snapshot.content, availableTags),
  }
}

// Keep the content displayed in the review independent of further editor state changes.
export function planPostWrite(post: EditablePost | undefined, intent: PostIntent, snapshot: PostAutosaveSnapshot) {
  if (intent === "revision" || (intent === "draft" && post?.published)) {
    return { kind: "revision" as const, snapshot }
  }
  if (intent === "withdraw" && !post?.published) throw new Error("只有已发布的文章可以撤下。")
  const endpoint = post
    ? "/api/posts/" + encodeURIComponent(post.snapshot.slug) + "/update" + (intent === "withdraw" ? "?intent=withdraw" : "")
    : "/api/posts/create"
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (post) headers["If-Match"] = versionTag(post)
  return {
    kind: "write" as const, endpoint, method: post ? "PUT" : "POST", headers,
    payload: {
      title: snapshot.title, slug: snapshot.slug || null, content: snapshot.content,
      cover_image: snapshot.coverImage || null, excerpt: getPostExcerpt(snapshot.content),
      tags: snapshot.tags, published: intent === "publish",
    },
  }
}
