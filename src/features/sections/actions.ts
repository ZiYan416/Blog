"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireAdmin } from "@/lib/server-auth"
import { isReaderImage, resolveImgBedUrl } from "@/lib/image-hosts"
import { requestReaderBuild } from "@/server/reader-build"
import { sectionChange, sectionRow, type SectionChange } from "./model"

export async function changeSection(input: SectionChange) {
  if (process.env.READER_SECTIONS_ENABLED !== "true") return { error: "尚未开启栏目管理" }
  const db = await createClient()
  await requireAdmin(db)
  const parsed = sectionChange.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const change = parsed.data
  if (change.action !== "withdraw" && change.content.kind !== "friends") {
    const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
    for (const image of change.content.images) {
      if (image.url.startsWith("/") || !isReaderImage(new URL(resolveImgBedUrl(image.url)), origin)) {
        return { error: "请上传图片，或使用博客图床和公开文章存储的图片地址。" }
      }
    }
  }
  const now = new Date().toISOString()
  const current = change.current
  const rows = db.from("reader_sections")
  const publication = change.action === "publish"
    ? { published: change.content, published_at: now }
    : change.action === "withdraw" ? { published: null, published_at: null } : {}
  const fields = { ...publication, updated_at: now }
  const query = change.action !== "withdraw" && !change.current
    ? rows.insert({ draft: change.content, ...fields })
    : rows.update(change.action === "withdraw" ? fields : { draft: change.content, ...fields })
      .eq("id", current!.id).eq("updated_at", current!.updated_at)
  const { data, error } = await query.select("*").maybeSingle()
  if (error) {
    console.error("保存栏目失败", error.code, error.message)
    return { error: "保存失败，请检查栏目配置后重试。" }
  }
  if (!data) return { error: "内容已在别处更新。请先复制当前修改，再刷新页面。" }
  const row = sectionRow.parse(data)
  revalidatePath("/admin/sections")
  revalidatePath("/dashboard")
  const build = change.action === "save" ? undefined : await requestReaderBuild()
  return { row, build }
}
