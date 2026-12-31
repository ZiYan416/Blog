import { createClient } from '@/lib/supabase/server'
import { getAllTags } from '@/features/tags/actions'
import { TagManager } from '@/features/tags/components/tag-manager'
import { TagList } from '@/features/tags/components/tag-list'
import { readerUrl } from '@/lib/reader-url'

export const metadata = readerUrl('/') ? { robots: { index: false, follow: true } } : {}

export default async function TagsPage() {
  const supabase = await createClient()

  // Get user and admin status
  const { data: { user } } = await supabase.auth.getUser()
  let isAdmin = false

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single()
    isAdmin = profile?.is_admin || false
  }

  // Get all tags
  const tags = await getAllTags()

  return (
    <div className="container max-w-6xl mx-auto px-6 pt-8 md:pt-12 pb-12 md:pb-20">
      <div className="flex items-center justify-between mb-8 md:mb-12">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2 md:mb-4">
            {isAdmin ? '标签管理' : '所有标签'}
          </h1>
          <p className="text-sm md:text-base text-neutral-500">
            {isAdmin
              ? '管理全站文章标签，支持增删改查。'
              : '通过标签探索更多感兴趣的内容。'}
          </p>
        </div>
      </div>

      {isAdmin ? (
        <TagManager initialTags={tags} />
      ) : (
        <TagList tags={tags.filter(tag => tag.post_count > 0)} />
      )}
    </div>
  )
}
