import { createApp } from 'astro/app/entrypoint'
import { createSite, type Publication } from '../src/lib/site'
const app = createApp({ streaming: false })

export async function render(path: string, data: Publication) {
  return app.render(new Request(data.config.site + path), {
    locals: { site: createSite(data) },
  })
}
