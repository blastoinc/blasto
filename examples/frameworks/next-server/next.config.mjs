import { resolve } from 'node:path'

export default {
  // Keep the Node loader and its Wasm file together on the server.
  serverExternalPackages: ['@tour/seating'],
  turbopack: {
    // Include the shared rule beside the frameworks folder.
    root: resolve(import.meta.dirname, '../..'),
    rules: {
      '**/browser/client/rows.blasto': {
        condition: { all: ['development', 'node'] },
        loaders: [{
          loader: resolve(import.meta.dirname, '../next/seating.cjs'),
          options: { server: true, turbo: true },
        }],
        as: '*.js',
      },
    },
  },
  webpack(config, { dev, isServer }) {
    if (dev && isServer) {
      const rule = resolve(import.meta.dirname, '../../browser/client/rows.blasto')
      config.module.rules.push({
        test: file => file === rule,
        type: 'javascript/auto',
        loader: resolve(import.meta.dirname, '../next/seating.cjs'),
        options: { server: true },
      })
    }
    return config
  },
}
