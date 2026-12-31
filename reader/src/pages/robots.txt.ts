import { staticSite } from '../lib/static-site'
import { readerRobots } from '../../../src/features/reader/crawlers'
export function GET() {
  const { config } = staticSite()
  return new Response(readerRobots(config.site), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
