import { readFileSync } from 'node:fs'
import type { Publication } from './site'

function snapshot<T>(file: string): T {
  return JSON.parse(readFileSync('.cache/' + file + '.json', 'utf8'))
}

const publication = {
  config: snapshot<Publication['config']>('site'),
  posts: snapshot<Publication['posts']>('posts'),
  sections: snapshot<Publication['sections']>('sections'),
  translations: snapshot<Publication['translations']>('translations'),
}

export default function snapshotForRequest() {
  return publication
}
