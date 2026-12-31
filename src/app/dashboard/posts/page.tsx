import { DeletePostButton } from "@/features/posts/components/delete-post-button"
import { FeaturedToggle } from "@/features/posts/components/featured-toggle"
import { readerUrl } from "@/lib/reader-url"
import { setPostArchive } from "@/features/studio/archive-action"
import { loadStudioPosts } from "@/features/studio/load-posts"
import { PostLibrary } from "@/features/studio/post-library"
import { DashboardHeader } from "@/features/admin/components/dashboard-header"

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { posts, archives, records } = await loadStudioPosts()
  const { view } = await searchParams
  // Use the saved article's name and slug even when its working copy has a different title.
  const controls = Object.fromEntries(records.map(post => [post.id, <>
    {post.published && <FeaturedToggle id={post.id} isFeatured={post.featured} title={post.title} />}
    <DeletePostButton slug={post.slug} title={post.title} studio />
  </>]))
  return <PostLibrary key={view} posts={posts} view={view} controls={controls}
    archiveAction={archives ? setPostArchive : undefined} reader={readerUrl("/")}>
    <footer className="studio-tools">
      <DashboardHeader isAdmin publishedPostIds={posts.flatMap(p => p.published && p.id ? [p.id] : [])} />
    </footer>
  </PostLibrary>
}
