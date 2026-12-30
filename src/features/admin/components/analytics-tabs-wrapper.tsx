"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { ArrowLeft, ArrowUpRight } from "lucide-react"
import { StatsCard } from "./stats-card"
import { AnalyticsDateRange, ranges, type DateRange } from "./analytics-date-range"
import { metrics, type Metric } from "./analytics/chart-theme"
import { OverviewTab } from "./analytics/overview-tab"
import { ContentAnalyticsTab } from "./analytics/content-analytics-tab"
import { trafficReport, type ReportData } from "@/features/analytics/report"
import "./analytics/stats.css"

function Breakdown({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  return <section>
    <header><h2>{title}</h2></header>
    {total ? <ul>{rows.map(({ label, count }) => <li key={label}>
      <span>{label}</span><span className="stats-meter"><span style={{ width: count * 100 / total + "%" }} /></span>
      <strong>{count.toLocaleString("zh-CN")}</strong>
    </li>)}</ul> : <p className="studio-empty">暂无记录</p>}
  </section>
}

export function AnalyticsTabsWrapper({ data }: { data: ReportData }) {
  const params = useSearchParams()
  const post = params.get("post")
  const single = post ? data.articles.find(a => String(a.public_id) === post) : undefined
  const selectedRange = params.get("range")
  const range = selectedRange === "30d" || selectedRange === "all" ? selectedRange : "7d"
  const [metric, select] = useState<Metric>("pages")
  const current = useMemo(() => trafficReport(data, range, single?.public_id), [data, range, single])
  const { first, series } = current
  const trend = metric === "comments" ? series : first ? series.filter(row => row.day >= first) : []
  const overview = "/dashboard/stats?range=" + range
  const changeRange = (value: DateRange) => {
    const url = new URL(location.href)
    url.searchParams.set("range", value)
    window.history.replaceState(null, "", url)
  }

  if (post && !single) return <section className="studio-page stats">
    <h1>文章已撤下或不存在</h1><Link className="stats-link" href={overview}>返回全站统计</Link>
  </section>
  return <section className="studio-page stats">
    {single && <Link className="stats-link stats-back" href={overview}><ArrowLeft size={15} /> 全站统计</Link>}
    <header className="studio-heading">
      <h1>{single ? "文章统计" : "访问统计"}</h1>
      <AnalyticsDateRange value={range} onChange={changeRange} />
    </header>
    {single && <div className="stats-article">
      <h2>{single.title}</h2>
      <p>累计阅读 {single.views.toLocaleString("zh-CN")}　公开评论 {single.comments}</p>
    </div>}
    <div className="stats-metrics" aria-label={ranges[range]}>
      {(Object.keys(metrics) as Metric[]).map(key =>
        <StatsCard key={key} metric={key} value={current.totals[key]} selected={key === metric}
          select={select} rate={current.finishRate} single={!!single} />)}
    </div>
    <div className="stats-period">
      <h2>{metrics[metric].title}</h2>
      <details>
        <summary>统计口径</summary>
        <p>按北京时间汇总。每次打开可见页面记一次浏览。文章连续可见 1 秒记一次阅读，同一标签页切换语言或刷新不重复计数。到达文末只表示文末进入可视区，比例以阅读次数为分母。</p>
        <p>浏览和阅读趋势只含新版阅读站。文章累计阅读保留原有计数和经典版阅读。评论与回复只计已通过审核的内容。设备根据浏览窗口和触控能力估计。</p>
        <p>浏览统计不记录访客身份，也不推算独立访客数。{current.first && "首次记录于 " + current.first + "。"}</p>
      </details>
    </div>
    <OverviewTab key={metric + range + post} days={trend} metric={metric} range={ranges[range]} />
    {!single && <ContentAnalyticsTab articles={current.articles} range={range} key={range} />}
    <div className="stats-detail stats-dimensions">
      <Breakdown title="访问来源" rows={current.sources} />
      <Breakdown title="设备" rows={current.devices} />
      <Breakdown title="界面语言" rows={current.languages} />
    </div>
    {!single && <div className="stats-detail">
      <section>
        <header><h2>热门页面</h2><span>浏览次数</span></header>
        {current.topPages.length ? <ol>{current.topPages.slice(0, 10).map(({ page, title, count }, index) =>
          <li key={page}>
            <span className="stats-number">{String(index + 1).padStart(2, "0")}</span>
            {/^(?:\/post\/)\d+$/.test(page) && data.articles.some(p => p.public_id === Number(page.slice(6)))
              ? <Link href={overview + "&post=" + page.slice(6)}>{title}</Link> : <span>{title}</span>}
            <strong>{count.toLocaleString("zh-CN")}</strong>
          </li>)}</ol> : <p className="studio-empty">暂无浏览记录。</p>}
      </section>
      <div className="stats-actions">
        <section>
          <header><h2>站内查找</h2><span>次数</span></header>
          <ul>
            <li><span>搜索</span><strong>{current.searches}</strong></li>
            <li><span>没有结果的搜索</span><strong>{current.empty}</strong></li>
            <li><span>404 页面</span><strong>{current.missing}</strong></li>
          </ul>
        </section>
        <Breakdown title="项目入口点击" rows={current.projects} />
      </div>
    </div>}
    {single && <Link className="stats-link" href="/dashboard/comments">留言与评论 <ArrowUpRight size={15} /></Link>}
  </section>
}
