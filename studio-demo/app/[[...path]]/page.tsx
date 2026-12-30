import { notFound, redirect } from "next/navigation"
import { StudioHome } from "@/features/studio/home"
import { PostLibrary } from "@/features/studio/post-library"
import { mergeWorkingCopies } from "@/features/studio/posts"
import { PostForm } from "@/features/posts/components/post-form"
import { CommentManagement } from "@/features/admin/components/comment-management"
import { SettingsEditor } from "@/features/studio/settings-editor"
import { SectionEditor } from "@/features/sections/section-editor"
import { sectionKind, sectionNames } from "@/features/sections/model"
import { AnalyticsTabsWrapper } from "@/features/admin/components/analytics-tabs-wrapper"
import { ReviewQueue } from "../review-queue"
import { listReviews, loadReview, reviewIds } from "../../lib/reviews"
import { localAnalytics } from "../../lib/analytics"
import { managedUsers, visitorId } from "../../lib/accounts"
import { readStore } from "../../lib/store"
import { reader } from "../../lib/origins"
import { editSection, editSettings, localTags, setPostArchive } from "../actions"

export const dynamic = "force-dynamic"

export default async function DemoPage({ params, searchParams }: {
  params: Promise<{ path?: string[] }>
  searchParams: Promise<{ kind?: string; id?: string; view?: string }>
}) {
  const { path } = await params
  if (!path) redirect("/dashboard")
  const page = path.join("/")
  const query = await searchParams
  const db = readStore()

  if (page === "dashboard/reviews") {
    const items = listReviews(db)
    const selected = items.find(row => row.id === query.id)
    if (query.id && !selected) notFound()
    return <ReviewQueue items={items} selected={selected} article={selected && loadReview(selected.id)}
      history={selected ? !!selected.outcome : query.view === "history"} reader={reader} />
  }
  if (page === "admin/posts/new") return <PostForm key="new" local loadTagsAction={localTags} />
  if (/^admin\/posts\/[^/]+\/edit$/.test(page)) {
    const post = db.posts.find(item => item.id === path[2])
    if (!post) notFound()
    return <PostForm key={post.id} local loadTagsAction={localTags} initial={{
      id: post.id, public_id: post.public_id, published: !!post.published,
      snapshot: post.snapshot, created_at: post.created_at, updated_at: post.updated_at,
    }} />
  }
  if (page === "admin/sections") {
    const kind = sectionKind(query.kind)
    return <section className="studio-page">
      <header className="studio-heading"><h1>{sectionNames[kind]}</h1></header>
      <SectionEditor key={kind + query.id} initial={db.sections} kind={kind} entryId={query.id}
        action={editSection} local samples={db.samples} />
    </section>
  }
  if (page === "dashboard/settings") {
    return <SettingsEditor initial={db.settings} defaults={db.defaults} action={editSettings} local />
  }
  if (page === "dashboard/comments") {
    const users = new Map(managedUsers(db).map(user => [user.id, user]))
    const comments = db.comments.map(comment => {
      const item = db.posts.find(post => post.id === comment.post_id)
      return {
        ...comment, user: users.get(visitorId(comment))!,
        post: item ? { id: item.id, title: item.snapshot.title, public_id: item.public_id } : null,
      }
    })
    return <section className="studio-page">
      <header className="studio-heading"><h1>留言与评论</h1>
        <a href={reader + "/guestbook/"} target="_blank" rel="noopener noreferrer">打开留言簿 ↗</a>
      </header>
      <CommentManagement initialComments={comments} guestbookUrl={reader + "/guestbook/"} reader={reader} />
    </section>
  }
  if (page === "dashboard/stats") return <AnalyticsTabsWrapper data={localAnalytics(db)} />
  const counts = new Map((page === "dashboard/posts" ? localAnalytics(db).articles : []).map(row => [row.public_id, row]))
  const posts = mergeWorkingCopies(
    db.posts.map(({ id, public_id, updated_at, snapshot, published }) =>
      ({ id, public_id, title: snapshot.title, published: !!published, archived: published?.archived, updated_at,
        views: counts.get(public_id)?.views, comments: counts.get(public_id)?.comments })),
    db.autosaves.map(item => ({ post_id: item.postId, title: item.snapshot.title, updated_at: item.updatedAt })),
  )
  if (page === "dashboard") {
    const pending = db.comments.filter(comment => !comment.approved)
    return <StudioHome reviewCount={reviewIds().filter(id => !db.reviewOutcomes?.[id]).length} posts={posts} pending={pending} count={pending.length}
      sections={db.sections.filter(row => !db.samples.includes(row.id))} />
  }
  if (page === "dashboard/posts") return <PostLibrary key={query.view} posts={posts} reader={reader} view={query.view} archiveAction={setPostArchive} />
  if (page === "profile" || page === "dashboard/profile" || page === "dashboard/users") redirect("/dashboard")
  notFound()
}
