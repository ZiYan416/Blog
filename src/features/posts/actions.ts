'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { AccessError } from '@/lib/server-auth'
import { articleWriter } from '@/server/publication/articles'

export async function incrementViewCount(slug: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('increment_post_view', {
    post_slug: slug,
  })

  if (error) {
    return { error: 'Failed to record view' }
  }

  return { count: typeof data === 'number' ? data : null }
}

export async function toggleFeaturedStatus(id: string, currentStatus: boolean) {
  try {
    const writer = await articleWriter()
    const result = await writer.feature(id, !currentStatus)
    if (!result.error) revalidatePath('/dashboard/posts')
    return result
  } catch (error) {
    if (error instanceof AccessError) return { error: error.message }
    throw error
  }
}
