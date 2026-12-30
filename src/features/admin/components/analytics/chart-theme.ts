import { Eye, BookOpen, MessagesSquare, BookOpenCheck } from "lucide-react"
import type { Traffic, TrafficDay } from "@/features/analytics/report"

export const metrics = {
  pages: { label: "页面浏览", title: "浏览趋势", unit: "次", icon: Eye },
  reads: { label: "文章阅读", title: "阅读趋势", unit: "次", icon: BookOpen },
  finishes: { label: "到达文末", title: "文末到达趋势", unit: "次", icon: BookOpenCheck },
  comments: { label: "公开留言与评论", title: "互动趋势", unit: "条", icon: MessagesSquare },
}
export type Metric = keyof Traffic
export type Day = TrafficDay

export function chartValues(days: Day[], metric: Metric) {
  const precision = days.length > 45 ? 7 : 10
  const groups = new Map<string, number>()
  for (const entry of days) {
    const date = entry.day.slice(0, precision)
    groups.set(date, (groups.get(date) ?? 0) + entry[metric])
  }
  return Array.from(groups, ([date, value]) => ({ date, value }))
}
