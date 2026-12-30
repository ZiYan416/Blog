"use server"

import { revalidatePath } from "next/cache"
import { invalidatePublishedPosts } from "@/server/cache"
import { studioSession } from "./guard"
import { archiveChange, archiveConflict, type ArchiveChange } from "./archive"

export async function setPostArchive(input: ArchiveChange) {
  const { db } = await studioSession()
  const parsed = archiveChange.safeParse(input)
  if (!parsed.success) return { error: "请选择要归档或恢复的文章。" }
  const { ids, archived } = parsed.data
  const { error } = await db.rpc("set_post_archive", { p_ids: ids, p_archived: archived })
  if (error) {
    if (error.code === "PT409") return { error: archiveConflict }
    console.error("更新文章归档失败", error.code, error.message)
    return { error: "更新归档失败，请稍后重试。" }
  }

  revalidatePath("/dashboard/posts")
  revalidatePath("/dashboard")
  revalidatePath("/post")
  revalidatePath("/tag")
  return { build: await invalidatePublishedPosts(true) }
}
