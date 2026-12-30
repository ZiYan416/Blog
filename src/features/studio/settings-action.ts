"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireAdmin } from "@/lib/server-auth"
import { requestReaderBuild } from "@/server/reader-build"
import { settingsChange, settingsRow, type SettingsChange } from "./settings"

export async function changeSettings(input: SettingsChange) {
  if (process.env.READER_SECTIONS_ENABLED !== "true") return { error: "尚未开启站点设置。" }
  const db = await createClient()
  await requireAdmin(db)
  const parsed = settingsChange.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const { version, content, action } = parsed.data
  const fields = {
    draft: content,
    updated_at: new Date().toISOString(),
    ...(action === "publish" ? { published: content } : {}),
  }
  const rows = db.from("reader_settings")
  const query = version
    ? rows.update(fields).eq("id", true).eq("updated_at", version)
    : rows.insert(fields)
  const { data, error } = await query.select("draft, published, updated_at").maybeSingle()
  if (error && error.code !== "23505") {
    console.error("站点设置保存失败", error.code, error.message)
    return { error: "站点设置保存失败，请检查数据库配置。" }
  }
  if (!data) return { error: "设置已在别处更新。请先复制当前修改，再刷新页面。" }
  revalidatePath("/dashboard/settings")
  const build = action === "publish" ? await requestReaderBuild() : undefined
  return { row: settingsRow.parse(data), build }
}
