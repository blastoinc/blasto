import { resolve } from 'node:path'
import blasto from '../../../tools/vite-plugin/index.mjs'

// Keep Astro rooted at the app. The Vite plugin needs the shared rule inside
// its root, with access limited to this starter and its dependencies.
export default function live(root = resolve('..')) {
  const rule = 'browser/client/rows.blasto'
  const app = 'web-more/astro'
  const cacheDir = resolve(root, 'web-more/node_modules/.vite-live-astro')
  return {
    root: resolve(root, app),
    server: { host: '127.0.0.1' },
    devToolbar: { enabled: false },
    vite: {
      root, cacheDir,
      server: {
        fs: { allow: [app, rule, 'web-more/style.css', 'frameworks/live.js', cacheDir] },
      },
      resolve: { alias: { '../../seating.js': resolve(root, 'frameworks/live.js') } },
      plugins: [{
        name: 'local-astro',
        enforce: 'pre',
        // This page has no toolbar. Its dependencies live outside the Vite root.
        configEnvironment: {
          order: 'post',
          handler(name, options) {
            if (name === 'client') {
              options.optimizeDeps.include = options.optimizeDeps.include.filter(id => !id.startsWith('astro'))
            }
          },
        },
        // Resolve virtual server imports from the starter's npm installation.
        resolveId(name, importer) {
          if (name.startsWith('astro/') && (!importer || importer.includes('\0'))) {
            return this.resolve(name, resolve('astro/live.mjs'), { skipSelf: true })
          }
        },
      }, blasto({ compiler: process.env.BLASTO, hotErrors: 'event', modules: { [rule]: ['seating'] } })],
    },
  }
}
