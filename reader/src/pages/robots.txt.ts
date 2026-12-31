import { staticSite } from '../lib/static-site'
export function GET() {
  const { config } = staticSite()
  return new Response('User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /admin/\nDisallow: /auth/\nDisallow: /api/\nSitemap: ' + config.site + '/sitemap.xml\n')
}
