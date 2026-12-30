"use client"

import { useState } from "react"
import { useUnsavedForm } from "@/features/studio/use-unsaved-form"
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronLeft, Globe2, ImagePlus, Plus, Search, X } from "lucide-react"
import { BLOG_IMAGE_ACCEPT, uploadBlogImages } from "@/features/posts/image-upload"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import "./collection.css"
import type { changeSection } from "./actions"
import { sectionNames as names, sectionSchema, type SectionContent, type SectionRow, type SectionImage } from "./model"

type Kind = SectionContent["kind"]

function blank(kind: Kind): SectionContent {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date())
  if (kind === "notes") return { kind, date, text: "", images: [] }
  if (kind === "gallery") return { kind, date, title: "", images: [] }
  return { kind, title: "", url: "", description: "" }
}

function state(row: SectionRow) {
  if (!row.published) return "草稿"
  return JSON.stringify(row.draft) === JSON.stringify(row.published) ? "已发布" : "有新草稿"
}

export function SectionEditor({ initial, action, kind, entryId, local = false, samples = [] }: {
  kind: Kind
  entryId?: string
  local?: boolean
  samples?: string[]
  initial: SectionRow[]
  action: typeof changeSection
}) {
  const [filter, setFilter] = useState("")
  const [editing, setEditing] = useState(Boolean(entryId) || !initial.some(row => row.draft.kind === kind))
  const [rows, setRows] = useState(initial)
  const [selected, setSelected] = useState(() => initial.find(row => row.id === entryId && row.draft.kind === kind) ?? null)
  const [entry, setEntry] = useState(() => selected?.draft ?? blank(kind))
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const items = rows.filter(row => row.draft.kind === entry.kind)
    .sort((a, b) => {
      if (a.draft.kind !== "friends" && b.draft.kind !== "friends") {
        const byDate = b.draft.date.localeCompare(a.draft.date)
        if (byDate) return byDate
      }
      return Date.parse(b.updated_at) - Date.parse(a.updated_at)
    })

  useUnsavedForm(dirty || busy)

  function select(row: SectionRow | null) {
    setEditing(true)
    if (selected === row) return
    if (dirty && !window.confirm("还有未保存的修改。放弃修改并切换吗？")) return
    setEntry(row?.draft ?? blank(kind))
    setSelected(row)
    setDirty(false)
    setNotice("")
    setError("")
  }

  function edit(data: SectionContent) {
    setEntry(data)
    setDirty(true)
    setNotice("")
    setError("")
  }

  function setPictures(images: SectionImage[]) {
    if (entry.kind !== "friends") edit({ ...entry, images })
  }

  function move(index: number, by: number) {
    if (entry.kind === "friends") return
    const images = [...entry.images]
    const [image] = images.splice(index, 1)
    images.splice(index + by, 0, image)
    setPictures(images)
  }

  async function upload(files: File[]) {
    if (!files.length || entry.kind === "friends" || busy) return
    const limit = entry.kind === "notes" ? 9 : 60
    if (entry.images.length + files.length > limit) {
      setError("最多可以添加 " + limit + " 张图片。")
      return
    }
    setBusy(true)
    setNotice("正在上传图片…")
    try {
      const results = await uploadBlogImages(files, { folder: "sections/" + entry.kind })
      const added = results.flatMap(item => item.url ? [{ url: item.url, caption: "" }] : [])
      if (added.length) setPictures([...entry.images, ...added])
      setError(results.flatMap(item => item.error ? [item.file.name + " " + item.error.message] : []).join("，"))
      setNotice(added.length ? "已上传 " + added.length + " 张图片，请保存修改。" : "")
    } finally {
      setBusy(false)
    }
  }

  async function save(operation: "save" | "publish" | "withdraw") {
    if (busy) return
    const current = selected ? { id: selected.id, updated_at: selected.updated_at } : null
    if (operation === "withdraw" && (!current || dirty || !window.confirm("撤下后将保留草稿，确认撤下吗？"))) return
    const parsed = sectionSchema.safeParse(entry)
    if (!parsed.success) return setError(parsed.error.issues[0].message)
    if (operation === "publish" && !window.confirm("确认公开当前内容及全部配图吗？")) return
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const result = operation === "withdraw"
        ? await action({ action: "withdraw", current: current! })
        : await action({ action: operation, current, content: parsed.data })
      if (!result.row) return setError(result.error)
      const row = result.row
      setRows(prev => [row, ...prev.filter(item => item.id !== row.id)])
      setSelected(row)
      setEntry(row.draft)
      setDirty(false)
      if (operation === "save") return setNotice("草稿已保存，公开内容保持不变。")
      const saved = operation === "publish" ? "已发布。" : "已撤下，草稿已保留。"
      if (local) return setNotice(saved + "阅读站已更新。")
      const build = result.build
      setNotice(saved + (build?.status === "accepted" ? "阅读站正在更新。"
        : build?.status === "failed" ? "阅读站更新失败，请重新构建。" + build.reason
        : "请重新构建阅读站。"))
    } catch (cause) {
      console.error("栏目请求失败", cause)
      setError("无法确认保存结果。请保留修改并检查当前登录和网络状态。")
    } finally {
      setBusy(false)
    }
  }

  const matches = items.filter(row => {
    const value = row.draft
    const content = value.kind === "notes" ? value.text : value.kind === "friends"
      ? [value.title, value.description, value.url].join(" ") : [value.title, ...value.images.map(i => i.caption)].join(" ")
    return content.toLowerCase().includes(filter.trim().toLowerCase())
  })
  const limit = kind === "notes" ? 9 : 60
  const displayPicture = (url: string) => local ? url.startsWith("/media/") : url.startsWith("https://")
  return (
    <fieldset disabled={busy} aria-busy={busy} className="collection-workspace" data-editing={editing}>
      <aside aria-label={names[kind] + "列表"}>
        <div className="collection-tools">
          <label><Search size={16} /><input type="search" aria-label={"搜索" + names[kind]}
            placeholder={"搜索" + names[kind]} value={filter} onChange={e => setFilter(e.target.value)} /></label>
          <Button type="button" onClick={() => select(null)}><Plus />新建{names[kind]}</Button>
        </div>
        <div className={"collection-library library-" + kind}>
          {matches.map(row => {
            const item = row.draft
            const source = samples.includes(row.id) ? { notes: "文章摘录", friends: "我的站点", gallery: "文章封面" }[kind] : ""
            const cover = item.kind === "friends" ? null : item.images[0]
            return (
              <button type="button" key={row.id} aria-pressed={selected?.id === row.id}
                onClick={() => select(row)}>
                {item.kind === "friends" && <span className="address-icon" aria-hidden="true">{Array.from(item.title)[0]}</span>}
                {cover && displayPicture(cover.url) &&
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cover.url} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                <span className="collection-item">
                  {item.kind === "notes" && <time dateTime={item.date}>{item.date.replaceAll("-", ".")}</time>}
                  <strong>{item.kind === "notes" ? item.text : item.title}</strong>
                  {item.kind === "friends" && <span>{new URL(item.url).hostname}</span>}
                  <small>
                    {item.kind === "gallery" && item.images.length + " 张 · "}
                    <span data-live={state(row) === "已发布"}>{state(row)}</span>{source && " · " + source}
                  </small>
                </span>
              </button>
            )
          })}
          {!matches.length && <p className="studio-empty">{filter ? "没有找到匹配内容。" : "还没有" + names[kind] + "。"}</p>}
        </div>
      </aside>
      <form className="collection-compose" onSubmit={event => { event.preventDefault(); void save("save") }}
        onPaste={event => {
          const files = Array.from(event.clipboardData.files).filter(file => file.type.startsWith("image/"))
          if (entry.kind === "friends" || !files.length) return
          event.preventDefault()
          void upload(files)
        }}>
        <header>
          <button type="button" className="collection-back" onClick={() => setEditing(false)}><ChevronLeft size={17} />列表</button>
          <h2>{selected ? "编辑" : "新建"}{names[kind]}</h2>
          <small>{dirty ? "未保存" : selected ? state(selected) : ""}</small>
        </header>
        {entry.kind === "notes" ? <div className="note-paper">
          <Textarea aria-label="碎片内容" rows={6} maxLength={3000} value={entry.text}
            placeholder="写下刚刚想到的事…" onChange={e => edit({ ...entry, text: e.target.value })} />
          <small>{entry.text.length} / 3000</small>
        </div> : <label>{entry.kind === "gallery" ? "相册名称" : "站点名称"}
          <Input value={entry.title} maxLength={80} placeholder={entry.kind === "gallery" ? "为这组照片起个名字" : "例如 Suzi Jay"}
            onChange={e => edit({ ...entry, title: e.target.value })} />
        </label>}
        {entry.kind === "friends" ? <>
          <label>站点网址<Input type="url" value={entry.url} autoCapitalize="none" placeholder="https://"
            onChange={e => edit({ ...entry, url: e.target.value })} /></label>
          <label>一句话简介<Textarea rows={3} maxLength={180} value={entry.description} placeholder="写一句介绍…"
            onChange={e => edit({ ...entry, description: e.target.value })} /></label>
          <div className="friend-proof">
            <span className="address-icon">{Array.from(entry.title.trim())[0] || <Globe2 size={18} />}</span>
            <div><strong>{entry.title || "站点名称"}</strong><p>{entry.description || URL.parse(entry.url)?.hostname || "站点预览"}</p></div>
            <ArrowUpRight size={17} />
          </div>
        </> : <>
          <div className="collection-meta">
            <label>日期<Input type="date" value={entry.date} onChange={e => edit({ ...entry, date: e.target.value })} /></label>
            <small>{entry.images.length} / {limit} 张</small>
          </div>
          <div className="collection-images">
            {entry.images.map((image, index) => {
              const update = (next: SectionImage) => setPictures(entry.images.map((item, i) => i === index ? next : item))
              return <div key={index} className="photo-field">
                <div className="photo-thumb">
                  {displayPicture(image.url) &&
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image.url} alt={image.caption} referrerPolicy="no-referrer" loading="lazy" />}
                  <span>{entry.kind === "gallery" && index === 0 ? "封面" : index + 1}</span>
                </div>
                {!local && <Input type="url" aria-label={"图片地址 " + (index + 1)} placeholder="图床地址 https://…" value={image.url}
                  onChange={e => update({ ...image, url: e.target.value })} />}
                <Input aria-label={"图注 " + (index + 1)} placeholder="添加图注…" maxLength={240} value={image.caption}
                  onChange={e => update({ ...image, caption: e.target.value })} />
                <div className="photo-options">
                  <button type="button" aria-label="上移" title="上移" disabled={!index} onClick={() => move(index, -1)}><ArrowLeft /></button>
                  <button type="button" aria-label="下移" title="下移" disabled={index === entry.images.length - 1} onClick={() => move(index, 1)}><ArrowRight /></button>
                  <button type="button" aria-label="从栏目移除图片" title="移除" onClick={() => setPictures(entry.images.filter((_, i) => i !== index))}><X /></button>
                </div>
              </div>
            })}
            {entry.images.length < limit && <label className="photo-add"
              onDragOver={event => event.preventDefault()} onDrop={event => {
                event.preventDefault()
                void upload(Array.from(event.dataTransfer.files))
              }}>
              <input type="file" className="sr-only" multiple accept={BLOG_IMAGE_ACCEPT}
                onChange={e => { void upload(Array.from(e.target.files ?? [])); e.target.value = "" }} />
              <ImagePlus size={23} /><span>{entry.kind === "gallery" ? "添加照片" : "添加配图"}</span>
              <small>选择、拖放或粘贴图片</small>
            </label>}
          </div>
          {!local && <div className="collection-url">
            {entry.images.length < limit && <button type="button" onClick={() => setPictures([...entry.images, { url: "", caption: "" }])}>＋ 添加图片地址</button>}
            <small>上传后的图片可公开访问，请勿上传私密照片。</small>
          </div>}
        </>}
        <footer>
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          {selected?.published && <Button type="button" disabled={dirty} variant="ghost" onClick={() => save("withdraw")}>撤下</Button>}
          <Button type="submit" variant="outline">存草稿</Button>
          <Button type="button" onClick={() => save("publish")}>{selected?.published ? "更新发布" : "发布"}</Button>
        </footer>
      </form>
    </fieldset>
  )
}
