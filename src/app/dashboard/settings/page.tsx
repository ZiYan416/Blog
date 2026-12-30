import { studioSession } from "@/features/studio/guard"
import { IMGBED_ORIGIN } from "@/lib/image-hosts"
import { defaultSiteSettings, settingsRow } from "@/features/studio/settings"
import { SettingsEditor } from "@/features/studio/settings-editor"
import { changeSettings } from "@/features/studio/settings-action"

export default async function SettingsPage() {
  if (process.env.READER_SECTIONS_ENABLED !== "true") return (
    <section className="studio-page">
      <h1>站点设置</h1>
      <p>当前尚未启用。请先安装栏目与站点设置迁移，再在后台和阅读站开启 READER_SECTIONS_ENABLED。</p>
    </section>
  )
  const { db } = await studioSession()
  const { data, error } = await db.from("reader_settings").select("draft, published, updated_at").maybeSingle()
  if (error) throw new Error("站点设置读取失败", { cause: error })
  return <SettingsEditor initial={settingsRow.nullable().parse(data)}
    defaults={defaultSiteSettings(IMGBED_ORIGIN)} action={changeSettings} />
}
