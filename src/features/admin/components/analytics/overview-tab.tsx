import { useState } from "react"
import { ChartNoAxesCombined } from "lucide-react"
import { chartValues, metrics, type Day, type Metric } from "./chart-theme"

const empty = {
  pages: "这段时间还没有页面浏览记录。",
  reads: "这段时间还没有文章阅读记录。",
  finishes: "还没有读者到达文末。",
  comments: "这段时间没有公开留言或评论。",
}

export function OverviewTab({ days, metric, range }: { days: Day[]; metric: Metric; range: string }) {
  const rows = chartValues(days, metric)
  const [selected, setSelected] = useState<number | null>(null)
  const maximum = Math.max(...rows.map(row => row.value), 0)
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  const { unit, title } = metrics[metric]
  if (!total) return <div className="stats-empty">
    <ChartNoAxesCombined size={28} strokeWidth={1.35} />
    <span>{days.length ? empty[metric] : "这段时间没有可用的统计记录。"}</span>
  </div>
  const current = rows[selected ?? rows.length - 1]
  const interval = Math.ceil(rows.length / 6)
  return <div className="stats-plot">
    <div className="stats-readout">
      <span>{range}共 <b>{total.toLocaleString("zh-CN")}</b> {unit}</span>
      <output>{current.date.replaceAll("-", ".")}　{current.value} {unit}</output>
    </div>
    <div className="stats-bars" role="group" aria-label={title} onMouseLeave={() => setSelected(null)}>
      {rows.map(({ date, value }, i) => {
        const label = date.length === 10 ? date.slice(5).replace("-", ".") : date.slice(2).replace("-", ".")
        return <button key={date} type="button"
          aria-label={date + " · " + value + " " + unit} aria-pressed={selected === i}
          onMouseEnter={() => setSelected(i)} onClick={() => setSelected(i)} onFocus={() => setSelected(i)}>
          <span style={{ height: (100 * value / maximum) + "%" }} />
          {(i % interval === 0 || i === rows.length - 1 && i % interval > interval / 2) && <small>{label}</small>}
        </button>
      })}
    </div>
  </div>
}
