import { describe, it, expect, vi } from "vitest"
import { dayOf } from "@/features/admin/activity"
import { recordActivity } from "@/features/analytics/events"
import { approvedActivity, trafficReport, type ReportData } from "@/features/analytics/report"

const reader = "https://blog.example.org"
const page = { event: "page", page: "/post/100024", read: true, source: "github", device: "phone", language: "zh" }
const receive = vi.fn(() => ({ total: 68, day: "2026-12-31" }))
const report = (data: unknown, origin = reader) => recordActivity(new Request("https://classic.example.org/api/reader/activity", {
  method: "POST", headers: { origin }, body: JSON.stringify(data),
}), reader, receive)

describe("anonymous activity", () => {
  it("uses the Shanghai calendar even on a UTC server", () => {
    expect(dayOf("2026-11-30T15:59:59Z")).toBe("2026-11-30")
    expect(dayOf("2026-11-30T16:00:00Z")).toBe("2026-12-01")
  })

  it("records an article open and a read together, without request metadata", async () => {
    expect((await report(page)).status).toBe(200)
    expect(receive).toHaveBeenCalledWith(page.page, ["pages","source.github","device.phone","lang.zh","reads"], null)
  })
  it("rejects extra fields, unbounded paths and invalid events before storage", async () => {
    receive.mockClear()
    for (const payload of [
      { ...page, url: "https://example.org/person" }, { ...page, page: "/post/9999999999" },
      { ...page, page: "/friend/" }, { ...page, page: "/" }, { ...page, source: "id@example.org" },
      { event: "project", project: "x", page: "/" }, { event: "finish", page: "/" },
      { event: "search", empty: true, page: "/search/", query: "personal" },
      { ...page, page: "/search/?q=hidden", read: false }, { ...page, page: "/dashboard", read: false },
    ]) expect((await report(payload)).status).toBe(400)
    expect((await report("x".repeat(513))).status).toBe(413)
    expect((await report(page, "https://evil.example.org")).status).toBe(403)
    expect(receive).not.toHaveBeenCalled()
  })
})

const data: ReportData = {
  today: "2026-12-31",
  rows: [
    { day: "2026-12-01", page: "/post/100024", counts: { pages: 99, reads: 98 } },
    { day: "2026-12-24", page: "/404/", counts: { pages: 3 } },
    { day: "2026-12-25", page: "/post/100024", counts: { pages: 6, reads: 5, finishes: 2, "lang.zh": 6 } },
    { day: "2026-12-29", page: "/post/100023", counts: { pages: 4, reads: 3, "source.github": 4 } },
    { day: "2026-12-31", page: "/search/", counts: { pages: 1, searches: 2, empty: 1 } },
    { day: "2027-01-01", page: "/", counts: { pages: 99 } },
  ],
  articles: [
    { public_id: 100024, title: "A", views: 800, comments: 4 },
    { public_id: 100023, title: "B", views: 61, comments: 0 },
    { public_id: 100022, title: "C", views: 0, comments: 0 },
  ],
  approved: [{ day: "2026-12-31", article: 100024, count: 2 }, { day: "2026-12-31", article: null, count: 1 }],
  tags: [],
}
describe("site and article reports", () => {
  it("separates current readership, page views, historical totals, and comments", () => {
    const site = trafficReport(data, "7d")
    expect(site.totals).toEqual({ pages: 11, reads: 8, finishes: 2, comments: 3 })
    expect(site.topPages[0]).toEqual({ page: "/post/100024", title: "A", count: 6 })
    expect(site.searches).toBe(2)
    expect(site.empty).toBe(1)
    expect(site.articles).toHaveLength(3)
    expect(site.articles[0].views).toBe(800)
    expect(site.series).toHaveLength(7)
    expect(trafficReport(data, "30d").missing).toBe(3)
    expect(trafficReport(data, "all").totals.pages).toBe(113)
  })
  it("does not backfill traffic before the first observation or from a lifetime count", () => {
    const recent = trafficReport({ ...data, approved: [], rows: [data.rows[3]] }, "30d", 100023)
    expect(recent.series.map(row => row.day)).toEqual(["2026-12-29", "2026-12-30", "2026-12-31"])
    expect(recent.articles[0].views).toBe(61)
    expect(recent.totals.reads).toBe(3)
    expect(trafficReport({ ...data, rows: [], approved: [] }, "all").series).toEqual([])
  })
  it("scopes every breakdown and completion rate to the same article", () => {
    const selected = trafficReport(data, "7d", 100024)
    expect(selected.finishRate).toBe(40)
    expect(selected.totals.comments).toBe(2)
    expect(selected.languages[0]).toEqual({ label: "中文", count: 6 })
    expect(selected.sources.every(s => s.count === 0)).toBe(true)
    expect(selected.searches).toBe(0)
    expect(trafficReport(data, "all", 100022).finishRate).toBeNull()
  })
  it("counts valid article replies separately from guestbook messages and withdrawn content", () => {
    const entries = ["a", "a", null, "hidden"].map(post_id => ({ post_id, created_at: "2026-12-30T18:30:00Z" }))
    const { totals, approved } = approvedActivity(entries, new Map([["a",100024]]))
    expect(approved).toEqual([{ day: "2026-12-31", article: 100024, count: 2 }, { day: "2026-12-31", article: null, count: 1 }])
    expect(totals.get(100024)).toBe(2)
  })
})
