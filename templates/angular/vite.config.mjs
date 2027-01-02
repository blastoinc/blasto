import { defineConfig } from 'vite'
import blasto from '@blasto/vite-plugin'

export default defineConfig({
  // The entry is injected below, so let Vite prepare Angular before the first request.
  optimizeDeps: { include: ['@angular/compiler', '@angular/core', '@angular/platform-browser'] },
  server: { host: '127.0.0.1' },
  resolve: { alias: { './seating.js': '/src/live-seating.js' } },
  plugins: [
    blasto({
      compiler: process.env.BLASTO,
      loadTimeoutMs: 8000,
      declarations: true,
      hotErrors: 'event',
      modules: { 'src/main.blasto': ['seating'] },
    }),
    {
      name: 'angular-live-entry',
      // The Angular CLI adds its own script when it builds the static site.
      transformIndexHtml() {
        return [{
          tag: 'script',
          attrs: { type: 'module', src: '/src/live.js' },
          injectTo: 'body',
        }]
      },
    },
  ],
})
