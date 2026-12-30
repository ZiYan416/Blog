import type { ReaderPost } from './content'
import type { Sections } from './sections'
import type { Locale } from './i18n'

import data from './reader-snapshot'

export const config = data.config
export const collections: Sections = data.sections
export const posts: ReaderPost[] = data.posts
export const tags = [...new Map(posts.flatMap(p => p.tags.map(t => [t.slug, t] as const))).values()]
export const postPath = (post: ReaderPost) => '/post/' + post.public_id
export const date = (iso: string) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(iso)).replaceAll('-', '.')
export const years = [...new Set(posts.map(p => date(p.created_at).slice(0, 4)))]
const published: Record<'en' | 'ja', ReaderPost[]> = data.translations
const byId = (items: ReaderPost[]) => new Map(items.map(post => [post.public_id, post]))
const translated = { en:byId(published.en), ja:byId(published.ja) }
export const hasVersion = (locale: Locale, id: number) => locale === 'zh' || translated[locale].has(id)
export const postsFor = (locale: Locale) => locale === 'zh' ? posts :
  posts.map(post => translated[locale].get(post.public_id) ?? post)
