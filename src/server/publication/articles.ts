import "server-only"

import { extractManagedImageAssets } from "@/features/posts/image-assets"
import { writeConflict } from "@/features/posts/publication"
import { archiveChange, archiveConflict, type ArchiveAction, type ArchiveChange } from "@/features/studio/archive"
import { getPostExcerpt } from "@/features/posts/reading"
import { requireAdmin } from "@/lib/server-auth"
import { createClient } from "@/lib/supabase/server"
import { getValidationMessage, postPayloadSchema } from "@/lib/validation"
import { schedulePostTranslations } from "@/server/auto-translations"
import { publicationChanged } from "@/server/cache"
import { cleanupUnusedImageAssets } from "@/server/image-storage"
import { generatePostSlug } from "@/server/slug"

export type ArticleTarget = { slug: string; version: string | null; withdraw: boolean }

// Authorize once per operation. Neither the public renderer nor a review client
// can provide a different identity or bypass the database's write policies.
export async function articleWriter() {
  const db = await createClient()
  await requireAdmin(db)

  async function save(body: unknown, target?: ArticleTarget) {
    const parsed = postPayloadSchema.safeParse(body)
    if (!parsed.success) return { status: 400, error: getValidationMessage(parsed.error) }
    const input = parsed.data
    const slug = generatePostSlug(input.slug || input.title)
    if (!slug) return { status: 400, error: "标题无法生成有效链接" }
    const tagSlugs = input.tags.map(tag => generatePostSlug(tag))
    if (tagSlugs.some(tag => !tag)) return { status: 400, error: "标签无法生成有效链接" }

    const existing = target ? await db.from("posts")
      .select("id,title,excerpt,content,cover_image,published,updated_at,category")
      .eq("slug", target.slug).maybeSingle() : null
    if (existing?.error) {
      console.error("读取待更新的文章失败", existing.error.code)
      return { status: 500, error: "文章读取失败，请稍后重试" }
    }
    const previous = existing?.data
    if (target) {
      if (!previous) return { status: 404, error: "文章不存在" }
      const conflict = writeConflict(previous, target.version, input.published, target.withdraw)
      if (conflict) return conflict
    }

    const fields = {
      p_title: input.title, p_content: input.content,
      p_excerpt: input.excerpt || getPostExcerpt(input.content),
      p_cover_image: input.cover_image, p_tag_names: input.tags, p_tag_slugs: tagSlugs,
      p_category: previous && !Object.hasOwn(body as object, "category") ? previous.category : input.category,
      p_published: input.published,
    }
    // Both RPCs commit the article, tag names and associations atomically.
    const { data: post, error } = target && previous
      ? await db.rpc("update_reviewed_post", {
        ...fields, p_post_id: previous.id, p_expected_updated_at: previous.updated_at,
        p_current_slug: target.slug, p_new_slug: slug,
      }).single()
      : await db.rpc("create_post_with_tags", { ...fields, p_slug: slug }).single()
    if (error) {
      if (error.code === "PT409") return { status: 409, error: "文章已在其他页面更新，请重新对照最新版本。" }
      if (error.code === "23505") return { status: 409, error: "标题已存在" }
      console.error("保存文章失败", error.code, error.message)
      return { status: 500, error: "文章保存失败，请稍后重试。" }
    }

    if (previous?.published || post.published) publicationChanged("posts")
    if (post.published && (!previous?.published || previous.title !== post.title ||
        previous.excerpt !== post.excerpt || previous.content !== post.content)) {
      schedulePostTranslations(db, post.id)
    }
    if (!previous) return { post }
    const imageCleanup = await cleanupUnusedImageAssets(db, extractManagedImageAssets(previous.content, previous.cover_image))
    return { post, imageCleanup }
  }

  async function remove(slug: string) {
    const { data: post, error } = await db.from("posts").delete().eq("slug", slug)
      .select("content,cover_image,published").maybeSingle()
    if (error) {
      console.error("删除文章失败", error.code, error.message)
      return { status: 500, error: "文章删除失败，请稍后重试。" }
    }
    if (!post) return { status: 404, error: "文章不存在" }
    if (post.published) publicationChanged("posts")
    const imageCleanup = await cleanupUnusedImageAssets(db, extractManagedImageAssets(post.content, post.cover_image))
    return { success: true, imageCleanup }
  }

  async function archive(input: ArchiveChange): ReturnType<ArchiveAction> {
    const parsed = archiveChange.safeParse(input)
    if (!parsed.success) return { error: "请选择要归档或恢复的文章。" }
    const { ids, archived } = parsed.data
    const { error } = await db.rpc("set_post_archive", { p_ids: ids, p_archived: archived })
    if (error) {
      if (error.code === "PT409") return { error: archiveConflict }
      console.error("更新文章归档失败", error.code, error.message)
      return { error: "更新归档失败，请稍后重试。" }
    }
    publicationChanged("posts")
    return { success: true as const }
  }

  async function feature(id: string, featured: boolean) {
    const { data, error } = await db.from("posts").update({ featured }).eq("id", id).select("published").single()
    if (error) return { error: error.message }
    if (data.published) publicationChanged("posts")
    return { success: true }
  }

  return { save, remove, archive, feature }
}
