import Link from "next/link"
import { readerUrl } from "@/lib/reader-url"
import { loadStudioPosts } from "@/features/studio/load-posts"
import { PostLibrary } from "@/features/studio/post-library"
import { DashboardHeader } from "@/features/admin/components/dashboard-header"

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const posts = await loadStudioPosts()
  const { view } = await searchParams
  return <PostLibrary key={view} posts={posts} draftsOnly={view === "drafts"} reader={readerUrl("/")}>
    <footer className="studio-tools">
      <DashboardHeader isAdmin publishedPostIds={posts.flatMap(p => p.published && p.id ? [p.id] : [])} />
      <Link href="/post">在经典版管理精选与删除 ↗</Link>
    </footer>
  </PostLibrary>
}
