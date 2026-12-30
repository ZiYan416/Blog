"use client"

import { useState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { ArrowUpRight, BookOpen, Inbox, RefreshCw, Undo2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import type { Review, ReviewListItem } from "../lib/reviews"
import "@/features/posts/components/writer.css"
import "./review-queue.css"

const Preview = dynamic(() => import("@/features/posts/components/post-preview-modal").then(mod => mod.PostPreviewModal))
const when = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
})
const inbox = "/dashboard/reviews"
const past = inbox + "?view=history"

export function ReviewQueue({ items, selected, article, history, reader }: {
  items: ReviewListItem[]
  selected?: ReviewListItem
  article?: Review | null
  history: boolean
  reader: string
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [returning, setReturning] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const visible = items.filter(row => !!row.outcome === history)
  const pending = items.filter(row => !row.outcome).length
  const close = () => router.replace(history ? past : inbox, { scroll: false })

  async function decide(id: string, action: "return" | "publish") {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/reviews", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }),
      })
      if (!response.ok) {
        const message = response.headers.get("content-type")?.includes("application/json")
          ? (await response.json()).error : "审核失败，HTTP " + response.status
        throw new Error(message)
      }
      toast({ title: action === "publish" ? "稿件已发布" : "稿件已退回" })
      setReturning("")
      if (selected) router.replace(inbox)
      router.refresh()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "审核失败，请刷新后重试。"
      setError(message)
      if (selected) close()
    } finally {
      setBusy(false)
    }
  }

  return <section className="studio-page review-queue">
    <header className="studio-heading">
      <h1>待审稿件</h1>
      <button className="queue-refresh" type="button" onClick={() => router.refresh()} disabled={busy}>
        <RefreshCw size={15} />刷新
      </button>
    </header>
    <nav className="queue-tabs" aria-label="审核进度">
      <Link href={inbox} aria-current={history ? undefined : "page"} prefetch={false}>待审核 {pending}</Link>
      <Link href={past} aria-current={history ? "page" : undefined} prefetch={false}>已处理 {items.length - pending}</Link>
    </nav>
    {error && <p className="queue-alert" role="alert">{error}</p>}
    {!visible.length && <div className="queue-empty">
      <Inbox size={33} strokeWidth={1.4} />
      <h2>{history ? "还没有处理过的稿件" : "没有待审稿件"}</h2>
      {!history && <p>AI 提交的新文章和修订会出现在这里。确认发布前，读者看到的内容保持不变。</p>}
    </div>}
    {visible.map(row => (
      <article className="queue-item" key={row.id}>
        <div>
          <div className="queue-meta">
            <span>{row.originalId ? "修订 · " + row.originalId : "新文章"}</span>
            <time dateTime={row.submitted}>{when.format(new Date(row.submitted))}</time>
            {row.outcome && <span>{row.outcome.status === "returned" ? "已退回" : "已发布"}</span>}
          </div>
          <h2>{row.title}</h2><p>{row.summary}</p>
          {row.stale && <p className="queue-alert">原文已更新或撤下。请退回后按最新版本重新送审。</p>}
        </div>
        <div className="queue-tools">
          {returning === row.id ? <>
            <button type="button" onClick={() => setReturning("")} disabled={busy}>取消</button>
            <button className="queue-main" type="button" disabled={busy} onClick={() => decide(row.id, "return")}>确认退回</button>
          </> : <>
            {row.outcome?.status === "published" && <a target="_blank" rel="noopener noreferrer"
              href={reader + "/post/" + row.outcome.publicId}>查看文章<ArrowUpRight size={15} /></a>}
            {!row.outcome && <button type="button" onClick={() => setReturning(row.id)} disabled={busy}><Undo2 size={15} />退回</button>}
            <Link prefetch={false} className="queue-main" href={inbox + "?id=" + row.id} scroll={false}>
              <BookOpen size={15} />{row.originalId ? "对照审阅" : "预览稿件"}
            </Link>
          </>}
        </div>
      </article>
    ))}
    {selected && article && <Preview key={selected.id} post={article.draft} original={article.original} onClose={close}
      saving={busy} returnLabel="返回列表"
      onPublish={selected.outcome || selected.stale ? undefined : () => decide(selected.id, "publish")} />}
  </section>
}
