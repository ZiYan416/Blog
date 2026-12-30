"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { sectionChange, type SectionChange, type SectionRow } from "@/features/sections/model"
import { settingsChange, type SettingsChange } from "@/features/studio/settings"
import { archiveChange, archiveConflict, type ArchiveChange } from "@/features/studio/archive"
import { commit, readStore } from "../lib/store"

export async function localTags() {
  const store = readStore()
  return [...new Set(store.posts.flatMap(post => post.snapshot.tags))].sort()
}

export async function setPostArchive(input: ArchiveChange) {
  const parsed = archiveChange.safeParse(input)
  if (!parsed.success) return { error: "请选择要归档或恢复的文章。" }
  const { ids, archived } = parsed.data
  const db = readStore()
  for (const id of ids) {
    const article = db.posts.find(post => post.id === id)?.published
    if (!article || !!article.archived === archived) return { error: archiveConflict }
    article.archived = archived
  }
  commit(db, true)
  revalidatePath("/dashboard/posts")
  revalidatePath("/dashboard")
  return { build: undefined }
}

export async function editSettings(change: SettingsChange) {
  const result = settingsChange.safeParse(change)
  if (!result.success) return { error: result.error.issues[0].message }
  const { action, content, version } = result.data
  const db = readStore()
  if (version !== (db.settings?.updated_at ?? null)) return { error: "设置已更新，请先复制修改，再刷新页面。" }
  const row = {
    draft: content, updated_at: new Date().toISOString(),
    published: action === "publish" ? content : db.settings?.published ?? null,
  }
  db.settings = row
  commit(db, action === "publish")
  revalidatePath("/dashboard/settings")
  return { row, build: undefined }
}

export async function editSection(input: SectionChange) {
  const result = sectionChange.safeParse(input)
  if (!result.success) return { error: result.error.issues[0].message }
  const change = result.data
  const db = readStore()
  const existing = db.sections.find(item => item.id === change.current?.id)
  if (change.current && existing?.updated_at !== change.current.updated_at) {
    return { error: "内容已在别处更新，请先复制修改，再刷新页面。" }
  }
  const draft = change.action === "withdraw" ? existing!.draft : change.content
  if (existing && draft.kind !== existing.draft.kind) return { error: "不能切换已保存的栏目。" }
  if (draft.kind !== "friends" && draft.images.some(image => !Object.hasOwn(db.pictures, image.url))) {
    return { error: "请选择已上传的图片。" }
  }
  const now = new Date().toISOString()
  const row: SectionRow = {
    id: existing?.id ?? randomUUID(), draft, updated_at: now,
    published: change.action === "publish" ? draft : change.action === "withdraw" ? null : existing?.published ?? null,
    published_at: change.action === "publish" ? now : change.action === "withdraw" ? null : existing?.published_at ?? null,
  }
  // A replaced excerpt should no longer be attributed to its original article.
  if (change.action === "publish" && existing && JSON.stringify(existing.published) !== JSON.stringify(draft)) {
    db.samples = db.samples.filter(id => id !== row.id)
  }
  db.sections = [row, ...db.sections.filter(item => item.id !== row.id)]
  commit(db, change.action !== "save")
  revalidatePath("/admin/sections")
  return { row, build: undefined }
}
