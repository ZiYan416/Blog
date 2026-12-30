"use client"

import { useState } from "react"
import Link from "next/link"
import { PenLine, Search } from "lucide-react"
import { PostLine } from "./home"
import type { StudioPost } from "./posts"

export function PostLibrary({ posts, reader, draftsOnly, children }: {
  posts: StudioPost[]
  reader: string | null
  draftsOnly: boolean
  children?: React.ReactNode
}) {
  const [filter, setFilter] = useState(draftsOnly ? "drafts" : "all")
  const [search, setSearch] = useState("")
  const visible = posts.filter(post => {
    if (filter === "drafts" && post.published && !post.revision) return false
    if (filter === "public" && !post.published) return false
    return (post.title + " " + (post.public_id ?? "")).toLowerCase().includes(search.trim().toLowerCase())
  })

  return (
    <section className="studio-page">
      <header className="studio-heading">
        <h1>文章</h1>
        <div className="studio-quick"><Link href="/admin/posts/new" prefetch={false}><PenLine />写文章</Link></div>
      </header>
      <div className="studio-library">
        <div className="studio-tabs" aria-label="发布状态">
          {[["all", "全部"], ["drafts", "草稿与修订"], ["public", "已发布"]].map(([value, label]) =>
            <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value}>{label}</button>)}
        </div>
        <label><Search size={17} /><input type="search" value={search} placeholder="搜索标题或编号"
          aria-label="搜索标题或编号" onChange={e => setSearch(e.target.value)} /></label>
      </div>
      {visible.map(post => <PostLine post={post} reader={reader} showStats key={post.id ?? "new"} />)}
      {!visible.length && <p className="studio-empty">没有符合条件的文章。</p>}
      {children}
    </section>
  )
}
