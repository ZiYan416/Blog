import { staticSite } from '../lib/static-site'
import { sitemap } from '../lib/sitemap'

export const GET = () => sitemap(staticSite())
