import { type Metric, metrics } from "./analytics/chart-theme"

export function StatsCard({ metric, selected, value, select, rate, single }: {
  rate?: number | null
  single?: boolean
  metric: Metric
  selected: boolean
  value: number
  select: (metric: Metric) => void
}) {
  const { label, icon: Icon } = metrics[metric]
  return <button className="stats-metric" type="button" aria-pressed={selected} onClick={() => select(metric)}>
    <span><Icon size={17} />{single && metric === "comments" ? "公开评论" : label}</span>
    <strong>{value.toLocaleString("zh-CN")}{metric === "finishes" && rate != null && <small> {rate}%</small>}</strong>
  </button>
}
