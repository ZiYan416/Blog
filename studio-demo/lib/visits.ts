import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { dayOf, daysBefore } from "@/features/admin/activity"
import type { DailyRow } from "@/features/analytics/report"
import { folder, readStore, writeAtomic } from "./store"

const path = resolve(folder, "reader-daily.json")
const oldPath = resolve(folder, "visits.json")

export function readVisits(): DailyRow[] {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : []
}

// Existing local counts predate page analytics. Keep them in the lifetime figures only.
export function lifetimeViews(rows: DailyRow[]) {
  const result = new Map<number, number>()
  function add(id: number, count: number) {
    result.set(id, (result.get(id) ?? 0) + count)
  }
  if (existsSync(oldPath)) {
    const old: Record<string, Record<string, number>> = JSON.parse(readFileSync(oldPath, "utf8"))
    for (const totals of Object.values(old)) for (const [id, count] of Object.entries(totals)) add(Number(id), count)
  }
  for (const row of rows) if (row.counts.reads) add(Number(row.page.slice(6)), row.counts.reads)
  return result
}

export function recordVisit(page: string, keys: string[], readDay: string | null) {
  const id = page.startsWith("/post/") ? Number(page.slice(6)) : 0
  if (id && !readStore().posts.some(post => post.public_id === id && post.published)) return null
  if (page.startsWith("/tag/") && page !== "/tag/" &&
    !readStore().posts.some(post => post.published?.tags.some(tag => tag.slug === page.slice(5)))) return null

  const today = dayOf(new Date())
  const day = readDay ?? today
  if (readDay && day !== today && day !== daysBefore(today, 1)) return null
  const rows = readVisits()
  let row = rows.find(r => r.day === day && r.page === page)
  if (readDay && (!row || (row.counts.finishes ?? 0) >= (row.counts.reads ?? 0))) return null
  if (!row) {
    row = { page, day, counts: {} }
    rows.push(row)
  }
  for (const key of keys) row.counts[key] = (row.counts[key] ?? 0) + 1
  writeAtomic(path, JSON.stringify(rows))
  return { day, total: id ? lifetimeViews(rows).get(id) ?? 0 : null }
}
