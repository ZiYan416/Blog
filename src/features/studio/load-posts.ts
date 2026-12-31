import { supportsPostArchives } from "@/server/post-archives"
import { approvedActivity } from "@/features/analytics/report"
import { approvedComments } from "@/lib/analytics-helpers"
import { studioSession } from "./guard"
import { mergeWorkingCopies } from "./posts"

export async function loadStudioPosts() {
  const { db, user } = await studioSession()
  const withArchives = await supportsPostArchives()
  const columns = "id, title, slug, featured, public_id, published, updated_at, view_count"
  const [posts, copies, comments] = await Promise.all([
    withArchives
      ? db.from("posts").select(`${columns}, archived` as const).order("updated_at", { ascending: false })
      : db.from("posts").select(columns).order("updated_at", { ascending: false }),
    db.from("post_autosaves").select("post_id, title, updated_at").eq("author_id", user.id)
      .order("updated_at", { ascending: true }),
    approvedComments(db),
  ])
  if (posts.error || copies.error) throw new Error("读取文章与修订失败", { cause: posts.error || copies.error })
  const { totals } = approvedActivity(comments, new Map(posts.data.map(p => [p.id, p.public_id])))
  const rows = mergeWorkingCopies(posts.data.map(post => ({
    ...post, views: post.view_count, comments: totals.get(post.public_id) ?? 0,
  })), copies.data)
  return { posts: rows, archives: withArchives, records: posts.data }
}
