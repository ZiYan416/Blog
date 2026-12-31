import { postPath, type ReaderSite } from './site'
import { locales, localPath } from './i18n'
import { directoryPaths } from './discovery'

export function sitemap(site: ReaderSite) {
  const { config, postsFor, hasVersion } = site
  const indexes = directoryPaths(site)
  const rows = locales.flatMap(locale => {
    const url = (path:string) => config.site + localPath(locale,path)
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
