import { studioSession } from "@/features/studio/guard"
import { StudioHome } from "@/features/studio/home"
import { loadStudioPosts } from "@/features/studio/load-posts"
import { listManagedSections } from "@/server/repositories/sections"

export default async function DashboardPage() {
  const { db } = await studioSession()
  const [{ posts }, sections, pending] = await Promise.all([
    loadStudioPosts(),
    process.env.READER_SECTIONS_ENABLED === "true" ? listManagedSections(db) : [],
    db.from("comments").select("id, content, post_id", { count: "exact" })
      .eq("approved", false).order("created_at", { ascending: false }).limit(4),
  ])
  if (pending.error) throw new Error("读取待审核留言失败", { cause: pending.error })
  return <StudioHome posts={posts} sections={sections} pending={pending.data} count={pending.count ?? pending.data.length} />
}
