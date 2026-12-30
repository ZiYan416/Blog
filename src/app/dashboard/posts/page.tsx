import Link from "next/link"
import { readerUrl } from "@/lib/reader-url"
import { setPostArchive } from "@/features/studio/archive-action"
import { loadStudioPosts } from "@/features/studio/load-posts"
import { PostLibrary } from "@/features/studio/post-library"
import { DashboardHeader } from "@/features/admin/components/dashboard-header"

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { posts, archives } = await loadStudioPosts()
  const { view } = await searchParams
  return <PostLibrary key={view} posts={posts} view={view} archiveAction={archives ? setPostArchive : undefined} reader={readerUrl("/")}>
    <footer className="studio-tools">
      <DashboardHeader isAdmin publishedPostIds={posts.flatMap(p => p.published && p.id ? [p.id] : [])} />
      <Link href="/post">在经典版管理精选与删除 ↗</Link>
    </footer>
  </PostLibrary>
}
