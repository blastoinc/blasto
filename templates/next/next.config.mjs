import { resolve } from 'node:path'

export default {
  // Keep the local Node loader beside its Wasm file on the server.
  serverExternalPackages: ['@tour/seating'],
  turbopack: {
    root: import.meta.dirname,
    rules: {
      '**/src/main.blasto': {
        condition: { all: ['development', 'node'] },
        loaders: [resolve(import.meta.dirname, 'blasto/loader.cjs')],
        as: '*.js',
      },
    },
  },
}
