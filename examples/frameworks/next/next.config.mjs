import { resolve } from 'node:path'

export default {
  output: 'export',
  turbopack: {
    // Include the seating rule and its helpers in the watched project.
    root: resolve(import.meta.dirname, '../..'),
    rules: {
      'seating-preview.json': {
        condition: 'development',
        loaders: [{ loader: resolve(import.meta.dirname, 'seating.cjs'), options: { preview: true } }],
        type: 'json',
      },
    },
  },
  webpack(config, { dev, isServer }) {
    if (dev && !isServer) {
      const asset = resolve(import.meta.dirname, '../kit/program.wasm')
      config.module.rules.push({
        test: file => file === asset,
        enforce: 'pre',
        loader: resolve(import.meta.dirname, 'seating.cjs'),
      })
    }
    return config
  },
}
