import { postPath, type ReaderSite } from './site'
import { locales, localPath, sections } from './i18n'

export function sitemap({ collections, config, postsFor, tags, hasVersion }: ReaderSite) {
  const rows = locales.flatMap(locale => {
    const url = (path:string) => config.site + localPath(locale,path)
    const indexes = ['/','/post/','/archive/','/tag/',...tags.map(t => '/tag/'+t.slug)]
    if (config.enabled) {
      for (const key of sections) {
        if (key === 'guestbook' || collections[key].length) indexes.push('/'+key+'/')
      }
    }
    return [
      ...indexes.map(path => '<url><loc>' + url(path) + '</loc></url>'),
      ...postsFor(locale, 'all').filter(p => hasVersion(locale,p.public_id)).map(p =>
        '<url><loc>' + url(postPath(p)) + '</loc><lastmod>' + p.updated_at + '</lastmod></url>'),
    ]
  })
  return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + rows.join('') + '</urlset>', {
    headers: { 'Content-Type': 'application/xml' },
  })
}
