import { dayOf } from "@/features/admin/activity"
import { approvedActivity, type ReportData } from "@/features/analytics/report"
import type { DemoStore } from "./store"
import { lifetimeViews, readVisits } from "./visits"

export function localAnalytics(db: DemoStore): ReportData {
  const rows = readVisits()
  const views = lifetimeViews(rows)
  const posts = db.posts.filter(post => !!post.published)
  const { approved, totals } = approvedActivity(db.comments.filter(row => row.approved),
    new Map(posts.map(post => [post.id, post.public_id])))
  const tags = new Map<string, ReportData["tags"][number]>()
  const articles = posts.map(({ public_id, published }) => {
    for (const { slug, name } of published!.tags) {
      tags.set(slug, { name, slug, value: (tags.get(slug)?.value ?? 0) + 1 })
    }
    return { public_id, title: published!.title, comments: totals.get(public_id) ?? 0, views: views.get(public_id) ?? 0 }
  })
  return { today: dayOf(new Date()), rows, approved, articles, tags: [...tags.values()] }
}
