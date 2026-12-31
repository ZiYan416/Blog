import { readFileSync } from 'node:fs'
import type { Publication } from './src/lib/site'

const dir = process.env.BLOG_STUDIO_VERIFY === '1' ? 'studio-verify' : 'studio'

// The middleware module lives longer than a single local publication.
export default function snapshotForRequest(): Publication {
  return JSON.parse(readFileSync('.cache/' + dir + '/publication.json', 'utf8'))
}
