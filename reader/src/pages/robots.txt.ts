import { config } from '../lib/site'
export function GET() {
  return new Response('User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /admin/\nDisallow: /auth/\nDisallow: /api/\nSitemap: ' + config.site + '/sitemap.xml\n')
}
