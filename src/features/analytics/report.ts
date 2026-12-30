import { dayOf, daysBefore } from "@/features/admin/activity"
import { pages } from "./events"

export const segments = {
  source: { direct: "直接或未知", internal: "站内", search: "搜索引擎", github: "GitHub", social: "社交平台", other: "其他外站" },
  device: { phone: "手机", tablet: "平板", desktop: "电脑" },
  lang: { zh: "中文", en: "English", ja: "日本語" },
  project: { home: "Suzi Jay", images: "图床", status: "状态监控" },
} as const
export type DailyRow = { day: string; page: string; counts: Record<string, number> }
export type ArticleSummary = { public_id: number; title: string; views: number; comments: number }
export type ReportData = {
  today: string
  rows: DailyRow[]
  articles: ArticleSummary[]
  approved: { day: string; article: number | null; count: number }[]
  tags: { name: string; slug: string; value: number }[]
}
export type Range = "7d" | "30d" | "all"
export type Traffic = { pages: number; reads: number; finishes: number; comments: number }
export type TrafficDay = Traffic & { day: string }

export function approvedActivity(entries: { created_at: string; post_id: string | null }[], publicIds: Map<string, number>) {
  const totals = new Map<number, number>()
  const groups = new Map<string, ReportData["approved"][number]>()
  for (const row of entries) {
    const article = row.post_id ? publicIds.get(row.post_id) : null
    if (article === undefined) continue
    if (article !== null) totals.set(article, (totals.get(article) ?? 0) + 1)
    const day = dayOf(row.created_at)
    const key = day + ":" + article
    const group = groups.get(key) ?? { day, article, count: 0 }
    group.count++
    groups.set(key, group)
  }
  return { totals, approved: [...groups.values()] }
}

export function trafficReport(data: ReportData, range: Range, article?: number) {
  const start = range === "all" ? "" : daysBefore(data.today, range === "7d" ? 6 : 29)
  const path = article ? "/post/" + article : null
  const byDay = new Map<string, TrafficDay>()
  const forDay = (day: string) => {
    const item = byDay.get(day) ?? { day, pages: 0, reads: 0, finishes: 0, comments: 0 }
    byDay.set(day, item)
    return item
  }
  const sources = new Map<string, number>()
  const popular = new Map<string, number>()
  const perArticle = new Map<number, Traffic>()
  const each = (id: number) => {
    const record = perArticle.get(id) ?? { pages: 0, reads: 0, finishes: 0, comments: 0 }
    perArticle.set(id, record)
    return record
  }
  const totals: Traffic = { pages: 0, reads: 0, finishes: 0, comments: 0 }
  let first: string | null = null
  for (const row of data.rows) {
    if (path && path !== row.page || row.day > data.today) continue
    if (!first || row.day < first) first = row.day
    if (row.day < start) continue
    const day = forDay(row.day)
    const post = row.page.startsWith("/post/") && row.page !== "/post/" ? each(Number(row.page.slice(6))) : undefined
    for (const key of ["pages", "reads", "finishes"] as const) {
      const count = row.counts[key] ?? 0
      day[key] += count
      totals[key] += count
      if (post) post[key] += count
    }
    if (row.counts.pages) popular.set(row.page, (popular.get(row.page) ?? 0) + row.counts.pages)
    for (const [key, count] of Object.entries(row.counts)) sources.set(key, (sources.get(key) ?? 0) + count)
  }
  for (const item of data.approved) {
    if (item.day < start || item.day > data.today || (article && article !== item.article)) continue
    forDay(item.day).comments += item.count
    totals.comments += item.count
    if (item.article) each(item.article).comments += item.count
  }
  // Fill gaps only after the first observation. Older lifetime counts cannot reconstruct daily visits.
  if (byDay.size) {
    const earliest = [...byDay.keys()].sort()[0]
    const since = start && first && first <= start ? start : earliest
    for (let day = since; day <= data.today; day = daysBefore(day, -1)) forDay(day)
  }
  const series = [...byDay.values()].sort((a,b) => a.day.localeCompare(b.day))
  const labels = new Map<string, string>(Object.entries(pages))
  for (const entry of data.articles) labels.set("/post/" + entry.public_id, entry.title)
  for (const tag of data.tags) labels.set("/tag/" + tag.slug, "标签 · " + tag.name)
  const topPages = [...popular].map(([page, count]) => ({ page, count, title: labels.get(page) ?? "已撤下的页面" }))
    .sort((a,b) => b.count - a.count || a.page.localeCompare(b.page))
  const breakdown = (key: keyof typeof segments) => Object.entries(segments[key])
    .map(([value, label]) => ({ label, count: sources.get(key + "." + value) ?? 0 }))
    .sort((a,b) => b.count - a.count)
  return {
    first, start: start || series[0]?.day || null, end: data.today, totals, series, topPages,
    articles: data.articles.filter(a => !article || a.public_id === article)
      .map(a => ({ ...a, period: each(a.public_id) }))
      .sort((a,b) => b.period.reads - a.period.reads || b.views - a.views || b.public_id - a.public_id),
    finishRate: totals.reads ? Math.round(1000 * totals.finishes / totals.reads) / 10 : null,
    sources: breakdown("source"), devices: breakdown("device"), languages: breakdown("lang"),
    searches: sources.get("searches") ?? 0, empty: sources.get("empty") ?? 0,
    missing: popular.get("/404/") ?? 0, projects: breakdown("project"),
  }
}
