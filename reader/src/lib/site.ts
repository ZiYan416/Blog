import type { ReaderPost } from './content'
import type { Sections } from './sections'
import type { Locale } from './i18n'

import data from './reader-snapshot'

export const config = data.config
export const collections: Sections = data.sections
export const posts: ReaderPost[] = data.posts
const listed = posts.filter(post => !post.archived)
export const tags = [...new Map(listed.flatMap(p => p.tags.map(t => [t.slug, t] as const))).values()]
export const postPath = (post: ReaderPost) => '/post/' + post.public_id
export const date = (iso: string) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(iso)).replaceAll('-', '.')
export const years = [...new Set(posts.map(p => date(p.created_at).slice(0, 4)))]
const published: Record<'en' | 'ja', ReaderPost[]> = data.translations
const byId = (items: ReaderPost[]) => new Map(items.map(post => [post.public_id, post]))
const translated = { en:byId(published.en), ja:byId(published.ja) }
export const hasVersion = (locale: Locale, id: number) => locale === 'zh' || translated[locale].has(id)
export function postsFor(locale: Locale, scope: 'active' | 'history' | 'all' = 'active') {
  const items = scope === 'active' ? listed : scope === 'history' ? posts.filter(post => post.archived) : posts
  if (locale === 'zh') return items
  return items.map(post => {
    const translation = translated[locale].get(post.public_id)
    return translation ? { ...translation, archived: post.archived } : post
  })
}
