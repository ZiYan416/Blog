"use client"

import { useEffect, useOptimistic, useState, useTransition } from "react"
import Link from "next/link"
import { Archive, ArchiveRestore, PenLine, Search, Undo2, X } from "lucide-react"
import { archiveLimit, type ArchiveAction, type ArchiveChange } from "./archive"
import { PostLine } from "./home"
import type { StudioPost } from "./posts"

export function PostLibrary({ posts, reader, view, archiveAction, controls, children }: {
  posts: StudioPost[]
  reader: string | null
  view?: string
  archiveAction?: ArchiveAction
  controls?: Record<string, React.ReactNode>
  children?: React.ReactNode
}) {
  const [filter, setFilter] = useState(view === "drafts" || view === "public" || (archiveAction && view === "history") ? view : "all")
  const [search, setSearch] = useState("")
  const [selection, setSelection] = useState<string[] | null>(null)
  const [busy, startTransition] = useTransition()
  const [undo, setUndo] = useState<ArchiveChange | null>(null)
  const [failures, setFailures] = useState<string[]>([])
  const [interacting, setInteracting] = useState(false)
  const [display, apply] = useOptimistic<(StudioPost & { pending?: boolean })[], ArchiveChange>(
    posts, (current, { ids, archived }) => {
      const changed = new Set(ids)
      return current.map(post => post.id && changed.has(post.id)
        ? { ...post, archived, pending: true } : post)
    },
  )
  useEffect(() => {
    if (!undo || busy || interacting) return
    const timer = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(timer)
  }, [undo, busy, interacting])
  const restoring = filter === "history"
  const visible = display.filter(post => {
    if (filter === "drafts" && post.published && !post.revision) return false
    if (filter === "public" && (!post.published || post.archived)) return false
    if (restoring && (!post.published || !post.archived)) return false
    return (post.title + " " + (post.public_id ?? "")).toLowerCase().includes(search.trim().toLowerCase())
  })
  const eligible = visible.flatMap(p => p.published && p.id && !!p.archived === restoring ? [p.id] : [])
  const tabs = [["all", "全部"], ["drafts", "草稿与修订"], ["public", "已发布"]]
  if (archiveAction) tabs.push(["history", "历史归档"])

  function move(ids: string[], archived: boolean, mode: "single" | "batch" | "undo") {
    if (!archiveAction || !ids.length || (mode !== "single" && busy)) return
    if (mode === "batch") {
      const message = archived
        ? "归档选中的 " + ids.length + " 篇文章？原链接、评论和阅读量都会保留。"
        : "将选中的 " + ids.length + " 篇文章恢复到文章列表和搜索中？"
      if (!window.confirm(message)) return
    }
    const change = { ids, archived }
    const single = ids.length === 1 && posts.find(post => post.id === ids[0])
    const target = single ? "《" + single.title + "》" : ids.length + " 篇文章"
    startTransition(async () => {
      apply(change)
      try {
        const result = await archiveAction(change)
        if ("error" in result) {
          setFailures(list => [...list, target + " " + result.error])
          return
        }
        setSelection(null)
        setInteracting(false)
        setUndo(previous => {
          if (mode === "undo") return null
          if (mode === "single" && previous?.archived === archived && previous.ids.length < archiveLimit) {
            return { ids: [...previous.ids, ...ids], archived }
          }
          return change
        })
      } catch (error) {
        console.error("无法确认归档操作", error)
        setFailures(list => [...list, target + " 未能确认结果，请刷新后核对。"])
      }
    })
  }

  return (
    <section className="studio-page">
      <header className="studio-heading">
        <h1>文章</h1>
        <div className="studio-quick">
          <Link href="/admin/posts/new" prefetch={false}><PenLine />写文章</Link>
          {archiveAction && filter !== "drafts" && !!eligible.length && !selection &&
            <button type="button" className="studio-batch" disabled={busy}
              onClick={() => { setSelection([]) }}>{restoring ? "批量恢复" : "批量归档"}</button>}
        </div>
      </header>
      <div className="studio-library">
        <div className="studio-tabs" aria-label="发布状态">
          {tabs.map(([value, label]) =>
            <button key={value} type="button" disabled={busy} onClick={() => {
              setFilter(value)
              setSelection(null)
            }} aria-pressed={filter === value}>{label}</button>)}
        </div>
        <label><Search size={17} /><input type="search" value={search} placeholder="搜索标题或编号"
          aria-label="搜索标题或编号" disabled={busy} onChange={e => {
            setSearch(e.target.value)
            setSelection(current => current && [])
          }} /></label>
      </div>
      {restoring && <div className="studio-history">
        <span>归档文章仍可通过原链接阅读。</span>
        {reader && <a href={new URL("/archive/", reader).href} target="_blank" rel="noopener noreferrer">查看历史归档 ↗</a>}
      </div>}
      {selection && <div className="studio-selection">
        <button disabled={busy || !eligible.length} onClick={() =>
          setSelection(selection.length === eligible.length ? [] : eligible.slice(0, archiveLimit))}>
          {selection.length === eligible.length ? "取消全选" : eligible.length > archiveLimit ? "选前 " + archiveLimit + " 篇" : "全选"}
        </button>
        <button disabled={busy || !selection.length} onClick={() => move(selection, !restoring, "batch")}>
          {restoring ? "恢复" : "归档"}所选（{selection.length}）
        </button>
        <button disabled={busy} onClick={() => setSelection(null)}>取消</button>
      </div>}
      {(failures.length > 0 || undo) && <div className="archive-feedback"
        onPointerEnter={() => setInteracting(true)} onPointerLeave={() => setInteracting(false)}
        onFocus={() => setInteracting(true)} onBlur={() => setInteracting(false)}>
        {!!failures.length && <div role="alert">
          <span>{failures.join(" ")}</span>
          <button type="button" aria-label="关闭错误提示" onClick={() => setFailures([])}><X size={16} /></button>
        </div>}
        {undo && <div role="status">
          <span>已{undo.archived ? "归档" : "恢复"} {undo.ids.length} 篇文章。</span>
          <button type="button" disabled={busy} onClick={() => move(undo.ids, !undo.archived, "undo")}>
            <Undo2 size={15} />撤销
          </button>
          <button type="button" aria-label="关闭归档提示" onClick={() => setUndo(null)}><X size={15} /></button>
        </div>}
      </div>}
      {visible.map(post => {
        const { id, archived } = post
        const action = (archived ? "恢复" : "归档") + "《" + post.title + "》"
        return <div key={id ?? "new"} className="studio-entry" data-actions={!!controls && !!id && !selection}>
          {selection && id && eligible.includes(id) &&
            <label className="studio-select">
              <input type="checkbox" aria-label={"选择《" + post.title + "》"} checked={selection.includes(id)}
                disabled={busy || (selection.length >= archiveLimit && !selection.includes(id))}
                onChange={e => setSelection(e.target.checked ? [...selection, id] : selection.filter(value => value !== id))} />
            </label>}
          <PostLine post={post} reader={reader} showStats />
          {!selection && id && controls?.[id]}
          {archiveAction && !selection && post.published && id &&
            <button type="button" className="studio-archive" title={action} aria-label={action}
              disabled={post.pending} aria-busy={!!post.pending} onClick={() => move([id], !archived, "single")}>
              {archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            </button>}
        </div>
      })}
      {!visible.length && <p className="studio-empty">没有符合条件的文章。</p>}
      {children}
    </section>
  )
}
