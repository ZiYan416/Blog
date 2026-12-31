import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'astro/config'

const { site, classic, preview } = JSON.parse(readFileSync(new URL('./.cache/site.json', import.meta.url), 'utf8'))
export default defineConfig({
  site,
  integrations: [{
    name: 'studio-origins',
    hooks: {
      'astro:build:done': ({ dir }) => {
        // Pages build-command variables aren't necessarily Worker bindings.
        // Only bake the two validated public origins into the deployment.
        const worker = new URL('_worker.js', dir)
        const source = readFileSync(worker, 'utf8')
        const marker = '/* BUILD_ORIGINS */ {}'
        if (!source.includes(marker)) throw new Error('缺少管理台站点地址占位符')
        writeFileSync(worker, source.replace(marker, () => JSON.stringify({ site, classic })))
      },
    },
  }],
  i18n: { defaultLocale:'zh', locales:['zh','en','ja'], routing:{ prefixDefaultLocale:false } },
  output: 'static',
  outDir: preview ? './.cache/demo' : './.cache/export',
  server: { port: 4321 },
  build: { inlineStylesheets: 'auto' },
  vite: { css: { postcss: { plugins: [] } } },
})
