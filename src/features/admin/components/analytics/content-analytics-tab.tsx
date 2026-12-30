import { useState } from "react"
import Link from "next/link"
import { ArrowRight, ChevronRight, Search } from "lucide-react"
import type { Range, trafficReport } from "@/features/analytics/report"

type Report = ReturnType<typeof trafficReport>
const pageSize = 8

export function ContentAnalyticsTab({ articles, range }: {
  articles: Report["articles"]
  range: Range
}) {
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(0)
  const text = query.trim().toLowerCase()
  const matches = articles.filter(p => (p.title + " " + p.public_id).toLowerCase().includes(text))
  const start = page * pageSize
  return <section className="stats-library">
    <header>
      <h2>文章明细</h2>
      <label><Search size={16} /><input type="search" placeholder="标题或文章编号" aria-label="搜索统计文章"
        value={query} onChange={e => { setQuery(e.target.value); setPage(0) }} /></label>
    </header>
    {matches.length > 0 ? <>
      <div className="stats-row stats-titles" aria-hidden="true">
        <span>文章</span><span>阅读</span><span>到达率</span><span>评论</span><span>累计阅读</span>
      </div>
      {matches.slice(start, start + pageSize).map(({ title, public_id, views, period }) => (
        <Link key={public_id} className="stats-row" prefetch={false} href={"/dashboard/stats?post=" + public_id + "&range=" + range}>
          <span>{title}<ChevronRight size={15} /></span>
          <span><em>阅读 </em>{period.reads.toLocaleString("zh-CN")}</span>
          <span><em>到达率 </em>{period.reads ? Math.round(period.finishes * 100 / period.reads) + "%" : "—"}</span>
          <span><em>评论 </em>{period.comments}</span>
          <span><em>累计 </em>{views.toLocaleString("zh-CN")}</span>
        </Link>
      ))}
    </> : <p className="studio-empty">{articles.length ? "没有找到这篇文章。" : "还没有公开文章。"}</p>}
    <footer><span>共 {matches.length} 篇</span>
      {matches.length > pageSize && <>
        <button type="button" disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
        <span>{page + 1} / {Math.ceil(matches.length / pageSize)}</span>
        <button type="button" disabled={start + pageSize >= matches.length} onClick={() => setPage(page + 1)}>下一页</button>
      </>}
      <Link href="/dashboard/posts">文章管理 <ArrowRight size={14} /></Link>
    </footer>
  </section>
}
