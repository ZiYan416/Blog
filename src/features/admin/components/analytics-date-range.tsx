export const ranges = { "7d": "近 7 天", "30d": "近 30 天", all: "全部时间" }
export type DateRange = keyof typeof ranges

export function AnalyticsDateRange({ value, onChange }: {
  value: DateRange
  onChange: (range: DateRange) => void
}) {
  return <div className="studio-tabs" aria-label="统计日期范围">
    {(Object.keys(ranges) as DateRange[]).map(range =>
      <button key={range} type="button" aria-pressed={range === value} onClick={() => onChange(range)}>
        {ranges[range]}
      </button>)}
  </div>
}
