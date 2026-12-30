import { defineConfig } from 'astro/config'
import { fileURLToPath } from 'node:url'

const verify = process.env.BLOG_STUDIO_VERIFY === '1'
const port = verify ? 4332 : 4322
const dir = verify ? './.cache/studio-verify' : './.cache/studio'
const snapshot = fileURLToPath(new URL(dir + '/publication.json', import.meta.url))
export default defineConfig({
  site: 'http://127.0.0.1:' + port,
  i18n: { defaultLocale:'zh', locales:['zh','en','ja'], routing:{ prefixDefaultLocale:false } },
  output: 'static',
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port },
  publicDir: dir + '/public',
  outDir: dir + '/build',
  cacheDir: dir + '/vite',
  vite: {
    css: { postcss: { plugins: [] } },
    resolve: { alias: [{ find: /^\.\/reader-snapshot$/, replacement: snapshot }] },
    server: {
      strictPort: true,
      // Publishing must not reload an open article or erase a guestbook draft.
      hmr: false,
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/studio-demo/**'] },
    },
    plugins: [{
      name: 'local-reader-only',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.headers.host !== '127.0.0.1:' + port) {
            res.writeHead(403)
            return res.end()
          }
          res.setHeader('X-Robots-Tag', 'noindex, nofollow')
          next()
        })
      },
    }],
  },
})
