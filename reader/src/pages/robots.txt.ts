import { config } from '../lib/site'
export function GET() {
  return new Response('User-agent: *\nAllow: /\nSitemap: ' + config.site + '/sitemap.xml\n')
}
