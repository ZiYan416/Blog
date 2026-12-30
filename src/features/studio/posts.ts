export type StudioPost = {
  id: string | null
  title: string
  public_id: number | null
  published: boolean
  archived?: boolean
  updated_at: string
  revision?: boolean
  views?: number
  comments?: number
}

export type PendingMessage = {
  id: string
  content: string
  post_id: string | null
}

export function mergeWorkingCopies(
  posts: StudioPost[],
  copies: { post_id: string | null; title: string; updated_at: string }[],
) {
  const byId = new Map(copies.map(item => [item.post_id, item]))
  const rows = posts.map(post => {
    const copy = byId.get(post.id)
    if (!copy) return post
    return { ...post, title: copy.title || post.title, updated_at: copy.updated_at, revision: true }
  })
  const latest = byId.get(null)
  if (latest) rows.push({
    id: null, public_id: null, title: latest.title || "未命名文章",
    published: false, updated_at: latest.updated_at, revision: true,
  })
  return rows.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
}
