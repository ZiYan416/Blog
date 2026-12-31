"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { Archive, ArchiveRestore, PenLine, Search } from "lucide-react"
import { showReaderBuildNotice } from "@/features/admin/reader-build-notice"
import { archiveLimit, type ArchiveAction } from "./archive"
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
  const [notice, setNotice] = useState("")
  const restoring = filter === "history"
  const visible = posts.filter(post => {
    if (filter === "drafts" && post.published && !post.revision) return false
    if (filter === "public" && (!post.published || post.archived)) return false
    if (restoring && (!post.published || !post.archived)) return false
    return (post.title + " " + (post.public_id ?? "")).toLowerCase().includes(search.trim().toLowerCase())
  })
  const eligible = visible.flatMap(p => p.published && p.id && !!p.archived === restoring ? [p.id] : [])
  const tabs = [["all", "全部"], ["drafts", "草稿与修订"], ["public", "已发布"]]
  if (archiveAction) tabs.push(["history", "历史归档"])

  function move(ids: string[], archive: boolean, title?: string) {
    if (!archiveAction || busy || !ids.length) return
    const target = title ? "《" + title + "》" : ids.length + " 篇文章"
    const message = archive
      ? "将" + target + "移入历史归档？文章将从常规列表和搜索中隐藏，原链接、评论和阅读量保留。"
      : "将" + target + "恢复到常规文章列表和搜索中？"
    if (!window.confirm(message)) return
    setNotice("")
    startTransition(async () => {
      const result = await archiveAction({ ids, archived: archive })
      if ("error" in result) {
        setNotice(result.error)
        return
      }
      setSelection(null)
      setNotice("已" + (archive ? "归档" : "恢复") + " " + ids.length + " 篇文章。")
      showReaderBuildNotice(result.build)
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
              onClick={() => { setNotice(""); setSelection([]) }}>{restoring ? "批量恢复" : "批量归档"}</button>}
        </div>
      </header>
      <div className="studio-library">
        <div className="studio-tabs" aria-label="发布状态">
          {tabs.map(([value, label]) =>
            <button key={value} type="button" disabled={busy} onClick={() => {
              setFilter(value)
              setSelection(null)
              setNotice("")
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
        <button disabled={busy || !selection.length} onClick={() => move(selection, !restoring)}>
          {restoring ? "恢复" : "归档"}所选（{selection.length}）
        </button>
        <button disabled={busy} onClick={() => setSelection(null)}>取消</button>
      </div>}
      {notice && <p className="studio-history" role="status">{notice}</p>}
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
              disabled={busy} onClick={() => move([id], !archived, post.title)}>
              {archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            </button>}
        </div>
      })}
      {!visible.length && <p className="studio-empty">没有符合条件的文章。</p>}
      {children}
    </section>
  )
}
