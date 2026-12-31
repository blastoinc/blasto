import { resolve } from 'node:path'

export default {
  output: 'export',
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
