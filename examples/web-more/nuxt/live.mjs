import { resolve } from 'node:path'
import { runCommand } from '@nuxt/cli'
import blasto from '../../../tools/vite-plugin/index.mjs'

export async function start(root = resolve('..'), port = 3000) {
  const rule = 'browser/client/rows.blasto'
  const app = resolve(root, 'web-more/nuxt')
  const loader = resolve(root, 'frameworks/live.js')
  const { result } = await runCommand('dev', [
    app, '--host', '127.0.0.1', '--port', String(port), '--no-fork', '--no-tui', '--no-takeover',
  ], {
    overrides: {
      vite: {
        // Nuxt configures two Vite builds. Only the browser imports Wasm and
        // accepts edits. Keep the server on its original root and settings.
        $client: {
          root,
          server: {
            fs: { allow: [resolve(root, rule), loader, resolve(root, 'web-more/style.css')] },
          },
          resolve: { alias: { '../seating.js': loader } },
          plugins: [blasto({ compiler: process.env.BLASTO, hotErrors: 'event', modules: { [rule]: ['seating'] } })],
        },
      },
    },
  })
  return result
}

if (import.meta.main) await start()
