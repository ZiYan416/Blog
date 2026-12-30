import { readFileSync } from 'node:fs'
import { defineConfig } from 'astro/config'

const { site, preview } = JSON.parse(readFileSync(new URL('./.cache/site.json', import.meta.url), 'utf8'))
export default defineConfig({
  site,
  i18n: { defaultLocale:'zh', locales:['zh','en','ja'], routing:{ prefixDefaultLocale:false } },
  output: 'static',
  outDir: preview ? './.cache/demo' : './dist',
  server: { port: 4321 },
  build: { inlineStylesheets: 'auto' },
  vite: { css: { postcss: { plugins: [] } } },
})
