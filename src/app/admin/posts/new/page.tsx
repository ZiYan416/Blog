import { getTagNames } from "@/features/tags/actions"
import { PostForm } from "@/features/posts/components/post-form"
import { translationsEnabled } from "@/features/translations/config"

export default function NewPostPage() {
  return <PostForm loadTagsAction={getTagNames} allowTranslations={translationsEnabled()} />
}
