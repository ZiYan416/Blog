"use client"

import { useState } from "react"
import { Globe2, Save, Send } from "lucide-react"
import "@/features/reader/home-quote.css"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useUnsavedForm } from "./use-unsaved-form"
import type { changeSettings } from "./settings-action"
import { homeIntro, siteSettings, type Language, type SettingsRow, type SiteSettings } from "./settings"

const languages = { zh: "中文", en: "English", ja: "日本語" }
const projectNames = { home: "Suzi Jay 主页", images: "图床", status: "状态监控" }

export function SettingsEditor({ initial, defaults, action, local = false }: {
  initial: SettingsRow | null
  defaults: SiteSettings
  action: typeof changeSettings
  local?: boolean
}) {
  const [row, setRow] = useState(initial)
  const [form, setForm] = useState(initial?.draft ?? defaults)
  const [locale, setLocale] = useState<Language>("zh")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const preview = homeIntro(form, locale)
  const dirty = JSON.stringify(form) !== JSON.stringify(row?.draft ?? defaults)
  useUnsavedForm(dirty || busy)
  const revised = JSON.stringify(row?.draft ?? defaults) !== JSON.stringify(row?.published ?? defaults)
  const canPublish = JSON.stringify(form) !== JSON.stringify(row?.published ?? defaults)

  function update(next: SiteSettings) {
    setForm(next)
    setNotice("")
    setError("")
  }

  function updateText(key: keyof typeof preview, value: string) {
    update({ ...form, [locale]: { ...form[locale], [key]: value } })
  }

  async function save(operation: "save" | "publish") {
    const result = siteSettings.safeParse(form)
    if (!result.success) {
      const issue = result.error.issues[0]
      const key = issue.path[0]
      if (key === "zh" || key === "en" || key === "ja") setLocale(key)
      setError(issue.message)
      return
    }
    if (operation === "publish" && !window.confirm("确认向读者发布三语首页与项目链接吗？")) return
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const saved = await action({ action: operation, content: result.data, version: row?.updated_at ?? null })
      if (!saved.row) return setError(saved.error)
      setRow(saved.row)
      setForm(saved.row.draft)
      if (operation === "save") return
      if (local) return setNotice("设置已发布，阅读站已更新。")
      setNotice("设置已发布。")
    } catch (cause) {
      console.error("保存站点设置失败", cause)
      setError("无法确认保存结果，请保留修改并检查连接。")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="studio-page">
      <header className="studio-heading"><h1>站点设置</h1>{(dirty || revised) && <span role="status">{dirty ? "有修改未保存" : "草稿已保存，尚未发布"}</span>}</header>
      <fieldset className="studio-settings" disabled={busy} aria-busy={busy}>
        <div className="studio-settings-grid">
          <div>
            <h2>首页自述</h2>
            <div className="studio-tabs" aria-label="编辑语言">
              {(Object.keys(languages) as Language[]).map(lang =>
                <button key={lang} type="button" aria-pressed={locale === lang} onClick={() => setLocale(lang)}>{languages[lang]}</button>)}
            </div>
            <label>问候<Input maxLength={60} value={form[locale].greeting} placeholder={form.zh.greeting}
              onChange={e => updateText("greeting", e.target.value)} /></label>
            <label>短句<Input maxLength={120} value={form[locale].byline} placeholder={form.zh.byline}
              onChange={e => updateText("byline", e.target.value)} /></label>
            <label>引文<Textarea rows={5} maxLength={700} value={form[locale].bio} placeholder={form.zh.bio}
              onChange={e => updateText("bio", e.target.value)} /></label>
            <p>引文会自动加上引号，GitHub 会链接到你的个人主页。英文和日文留空时沿用中文。</p>
          </div>
          <aside className="studio-proof">
            <small><Globe2 size={15} /> 首页预览 · {languages[locale]}</small>
            <h2>{preview.greeting}</h2>
            <div>{preview.byline}</div>
            <blockquote className="bio" lang={form[locale].bio ? locale : "zh"}>{preview.bio}</blockquote>
          </aside>
        </div>
        <div className="studio-projects">
          <h2>更多</h2>
          <p>只修改导航与页脚链接。图片上传和存储配置保持不变。</p>
          {(Object.keys(projectNames) as (keyof SiteSettings["links"])[]).map(key => (
            <label key={key}>{projectNames[key]}<Input type="url" value={form.links[key]} placeholder="https://"
              onChange={e => update({ ...form, links: { ...form.links, [key]: e.target.value } })} /></label>
          ))}
        </div>
        <div className="studio-save">
          {error && <span role="alert">{error}</span>}
          {notice && <span role="status">{notice}</span>}
          <Button type="button" variant="outline" disabled={!dirty} onClick={() => void save("save")}><Save />存草稿</Button>
          <Button type="button" disabled={!canPublish} onClick={() => void save("publish")}><Send />发布设置</Button>
        </div>
      </fieldset>
    </section>
  )
}
