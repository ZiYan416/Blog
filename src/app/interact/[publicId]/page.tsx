import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { CommentSection } from "@/features/posts/components/comment-section"
import { PostShareModal } from "@/features/posts/components/post-share-modal"
import { PostTipCodes } from "@/features/posts/components/post-tip-button"
import { getTagLinks, POST_CARD_SELECT } from "@/features/posts/model"
import { getPostPath, parsePostPublicId } from "@/features/posts/post-path"
import { readerUrl } from "@/lib/reader-url"
import { createPublicClient } from "@/lib/supabase/public"
import { getComments } from "@/server/repositories/comments"
import { getPublicProfile } from "@/server/repositories/profiles"

export const metadata: Metadata = {
  title: "文章互动",
  robots: { index: false, follow: false },
}

interface InteractionProps {
  params: Promise<{ publicId: string }>
  searchParams: Promise<{ panel?: string | string[] }>
}

export default async function InteractionPage({ params, searchParams }: InteractionProps) {
  const publicId = parsePostPublicId((await params).publicId)
  const { panel } = await searchParams
  if (publicId === null || (panel !== "comments" && panel !== "tip" && panel !== "share")) {
    notFound()
  }

  // Admin sessions on the classic site must not make drafts visible in the reader.
  const { data: post, error } = await createPublicClient()
    .from("posts")
    .select(POST_CARD_SELECT)
    .eq("public_id", publicId)
    .eq("published", true)
    .maybeSingle()
  if (error) throw error
  if (!post) notFound()

  if (panel === "comments") {
    const comments = await getComments(post.id)
    return <CommentSection postId={post.id} initialComments={comments} reader />
  }

  const author = post.author_id ? await getPublicProfile(post.author_id) : null
  if (panel === "tip") {
    if (!author?.enable_tipping || (!author.alipay_qr && !author.wechat_qr)) {
      return <p className="p-8 text-center">作者尚未开启赞赏。</p>
    }
    return (
      <section className="px-3 py-6 text-center">
        <h1 className="text-xl font-bold">赞赏 {author.display_name || "作者"}</h1>
        <PostTipCodes alipayQr={author.alipay_qr} wechatQr={author.wechat_qr} />
      </section>
    )
  }

  const url = readerUrl(getPostPath(post.public_id))
  if (!url) return <p className="p-8 text-center">尚未配置新版博客地址，暂时无法生成分享卡片。</p>

  return (
    <PostShareModal
      embedded
      post={{
        public_id: post.public_id,
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt,
        cover_image: post.cover_image,
        created_at: post.created_at,
        tags: getTagLinks(post.post_tags),
        author: author && { display_name: author.display_name, avatar_url: author.avatar_url },
        url,
      }}
    />
  )
}
