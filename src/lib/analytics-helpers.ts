import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/types'
import { approvedActivity, type ReportData } from '@/features/analytics/report'
import { dayOf } from '@/features/admin/activity'

type Client = SupabaseClient<Database>

// A Supabase response may stop at the project row limit. Read subsequent pages
// only when the reported total is larger than the rows already returned.
async function allRows<T>(read: (offset: number) => PromiseLike<{
  data: T[] | null
  count: number | null
  error: unknown
}>) {
  const rows: T[] = []
  while (true) {
    const { data, count, error } = await read(rows.length)
    if (error) throw error
    if (!data?.length) break
    rows.push(...data)
    if (count === null || rows.length >= count) break
  }
  return rows
}

export function approvedComments(db: Client) {
  return allRows(offset => db.from('comments').select('post_id, created_at', { count: 'exact' })
    .eq('approved', true).order('id').range(offset, offset + 999))
}

export async function getReaderReport(db: Client): Promise<ReportData> {
  const [rows, posts, comments, tags] = await Promise.all([
    allRows(offset => db.from('reader_daily').select('day, page, counts', { count: 'exact' })
      .order('day').order('page').range(offset, offset + 999)),
    allRows(offset => db.from('posts').select('id, public_id, title, view_count', { count: 'exact' })
      .eq('published', true).order('public_id').range(offset, offset + 999)),
    approvedComments(db),
    allRows(offset => db.from('tags').select('name, slug, post_count', { count: 'exact' })
      .gt('post_count', 0).order('slug').range(offset, offset + 999)),
  ])
  const { approved, totals } = approvedActivity(comments, new Map(posts.map(p => [p.id, p.public_id])))
  return {
    today: dayOf(new Date()), rows, approved,
    articles: posts.map(p => ({
      public_id: p.public_id, title: p.title, views: p.view_count, comments: totals.get(p.public_id) ?? 0,
    })),
    tags: tags.map(t => ({ name: t.name, slug: t.slug, value: t.post_count })),
  }
}
