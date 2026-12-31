import { fileURLToPath } from 'node:url'
import solid from 'vite-plugin-solid'
import live from '../../frameworks/vite.live.mjs'

export default live('solid', [solid(), {
  name: 'solid-local-dependencies',
  enforce: 'post',
  // Use the same Solid runtime for the component and the refresh helper.
  // The helper has a virtual path with no node_modules above it.
  config(options) {
    options.optimizeDeps.include = options.optimizeDeps.include.filter(
      name => name !== 'solid-js' && !name.startsWith('solid-js/'),
    )
    options.optimizeDeps.exclude.push('solid-js')
  },
  resolveId(source, importer) {
    if (source === 'solid-js' && importer === '/@solid-refresh') {
      return this.resolve(source, fileURLToPath(import.meta.url), { skipSelf: true })
    }
  },
}], 'web-more')
