import type { Publication, ReaderCard } from '../../../src/features/reader/publication'
import type { Locale } from './i18n'
export type { Publication } from '../../../src/features/reader/publication'

export const postPath = (post: ReaderCard) => '/post/' + post.public_id
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit',
})
export const date = (iso: string) => dateFormat.format(new Date(iso)).replaceAll('-', '.')

// Each request gets its own publication. Never share an article or locale between readers.
export function createSite({ config, posts, sections: collections, translations }: Publication) {
  const listed = posts.filter(post => !post.archived)
  const history = posts.filter(post => post.archived)
  const tags = [...new Map(listed.flatMap(p => p.tags.map(t => [t.slug, t] as const))).values()]
  const years = [...new Set(posts.map(p => date(p.created_at).slice(0, 4)))]
  const byId = (items: Publication['posts']) => new Map(items.map(post => [post.public_id, post]))
  const translated = { en:byId(translations.en), ja:byId(translations.ja) }
  const hasVersion = (locale: Locale, id: number) => locale === 'zh' || translated[locale].has(id)
  function postsFor(locale: Locale, scope: 'active' | 'history' | 'all' = 'active') {
    const items = scope === 'active' ? listed : scope === 'history' ? history : posts
    if (locale === 'zh') return items
    return items.map(post => {
      const translation = translated[locale].get(post.public_id)
      return translation ? { ...translation, archived: post.archived } : post
    })
  }
  return { config, collections, posts, tags, years, hasVersion, postsFor }
}

export type ReaderSite = ReturnType<typeof createSite>
