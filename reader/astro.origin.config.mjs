import { defineConfig } from 'astro/config'
import { fileURLToPath } from 'node:url'

// A Fetch entrypoint runs in the existing Next.js process. It has no listener,
// credentials, database client or writing routes of its own.
const origin = {
  name: 'blog-origin',
  hooks: {
    'astro:config:done': ({ setAdapter }) => setAdapter({
      name: 'blog-origin',
      entrypointResolution: 'auto',
      serverEntrypoint: fileURLToPath(new URL('./live/entry.ts', import.meta.url)),
      supportedAstroFeatures: {
        serverOutput: 'stable', staticOutput: 'unsupported', hybridOutput: 'unsupported',
        sharpImageService: 'unsupported', i18nDomains: 'unsupported', envGetSecret: 'unsupported',
      },
    }),
  },
}

export default defineConfig({
  output: 'server',
  // Public HTML is no-store. A hover or focus prefetch would repeat the GET on click.
  prefetch: false,
  adapter: origin,
  publicDir: './live/assets',
  srcDir: './live',
  outDir: './.cache/runtime',
  cacheDir: './.cache/runtime-vite',
  devToolbar: { enabled: false },
  image: { service: { entrypoint: 'astro/assets/services/noop' } },
  vite: { css: { postcss: { plugins: [] } }, ssr: { noExternal: true } },
})
