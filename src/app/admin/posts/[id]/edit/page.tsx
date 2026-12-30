import { notFound } from "next/navigation"
import { studioSession } from "@/features/studio/guard"
import { getTagNames } from "@/features/tags/actions"
import { getEditablePost } from "@/server/repositories/posts"
import { PostForm } from "@/features/posts/components/post-form"
import { translationsEnabled } from "@/features/translations/config"

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const { db } = await studioSession()
  const post = await getEditablePost(db, id)
  if (!post) notFound()
  return <PostForm key={id} loadTagsAction={getTagNames} allowTranslations={translationsEnabled()}
    initial={post} />
}
