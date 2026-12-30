import { studioSession } from "@/features/studio/guard"
import { CommentManagement } from "@/features/admin/components/comment-management"
import { readerUrl } from "@/lib/reader-url"

export default async function CommentsManagementPage() {
  const { db } = await studioSession()
  const { data, error } = await db.from("comments").select(`
    *, post:posts(id, title, public_id), user:profiles(id, display_name, avatar_url, email)
  `).order("created_at", { ascending: false })
  if (error) throw new Error("留言读取失败", { cause: error })

  return (
    <section className="studio-page">
      <header className="studio-heading"><h1>留言与评论</h1></header>
      <CommentManagement initialComments={data} guestbookUrl={readerUrl("/guestbook/") || "/interact/guestbook"}
        reader={readerUrl("/")?.replace(/\/$/, "") ?? ""} />
    </section>
  )
}
