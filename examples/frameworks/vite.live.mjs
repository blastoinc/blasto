import { defineConfig } from 'vite'
import blasto from '../../tools/vite-plugin/index.mjs'

// Each command serves one starter and the shared rule. Keep the rule
// inside the Vite root and restrict access to the files the app uses.
export default function live(name, plugins = []) {
  const app = 'frameworks/' + name
  const cacheDir = 'frameworks/node_modules/.vite-live-' + name
  const rule = 'browser/client/rows.blasto'
  return defineConfig({
    root: '..',
    publicDir: false,
    cacheDir,
    // Serve Svelte's ES modules directly. A second optimization pass for
    // generated imports can invalidate their URLs during the first load.
    optimizeDeps: { entries: [app + '/index.html'], exclude: ['svelte'] },
    server: {
      host: '127.0.0.1',
      fs: { allow: [rule, app, 'frameworks/live.js', 'frameworks/style.css', cacheDir] },
    },
    resolve: { alias: { '../seating.js': '/frameworks/live.js' } },
    plugins: [
      blasto({ compiler: process.env.BLASTO, modules: { [rule]: ['seating'] } }),
      ...plugins,
      {
        name: 'open-seating',
        // Vue and Svelte normally look for one dependency copy at the Vite
        // root. Here node_modules sits beside the app, one level below it.
        enforce: 'post',
        config(config) {
          config.resolve.dedupe = []
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url !== '/') return next()
            res.writeHead(302, { Location: '/' + app + '/' }).end()
          })
        },
      },
    ],
  })
}
