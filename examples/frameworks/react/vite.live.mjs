import { defineConfig } from 'vite'
import blasto from '../../../tools/vite-plugin/index.mjs'

// Both the starter and the shared rule must be inside the plugin's project root.
const cacheDir = 'frameworks/node_modules/.vite-live'
const rule = 'browser/client/rows.blasto'
export default defineConfig({
  root: '..',
  publicDir: false,
  cacheDir,
  optimizeDeps: { entries: ['frameworks/react/index.html'] },
  server: {
    host: '127.0.0.1',
    fs: { allow: [rule, 'frameworks/react', 'frameworks/style.css', cacheDir] },
  },
  resolve: { alias: { '../seating.js': '/frameworks/react/live.js' } },
  plugins: [
    blasto({ compiler: process.env.BLASTO, modules: { [rule]: ['seating'] } }),
    {
      name: 'open-seating',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url !== '/') return next()
          res.writeHead(302, { Location: '/frameworks/react/' }).end()
        })
      },
    },
  ],
})
