import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { writeDeclaration } from './declarations.mjs'
import { stripSymbols } from './strip.mjs'

const run = promisify(execFile)

function inside(root, file) {
  const path = relative(root, file)
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)
}

function exportsFor(names, hot) {
  return names.map((name, i) => {
    const key = JSON.stringify(name)
    const fn = hot ? `(...args) => state.api[${key}](...args)` : `api[${key}]`
    return `const fn${i} = ${fn}\nexport { fn${i} as ${name} }`
  })
}

// Only the config can choose an executable, a source file or a public helper.
// Do not interpret a query string from the dev server as compiler arguments.
export default function blasto({
  modules, compiler = 'blasto', declarations = false, hotErrors = 'overlay', stripSymbols: strip = false,
  loadTimeoutMs,
}) {
  // Keep the delay in the range supported by both browser and Node timers.
  if (loadTimeoutMs !== undefined &&
      (!Number.isInteger(loadTimeoutMs) || loadTimeoutMs < 1 || loadTimeoutMs > 2_147_483_647)) {
    throw new RangeError('loadTimeoutMs must be a whole number from 1 to 2147483647')
  }
  const entries = new Map()
  const builds = new Set()
  let root
  let cache
  let hot
  let stripBuild

  return {
    name: 'blasto',
    enforce: 'pre',

    async configResolved(config) {
      root = await realpath(config.root)
      cache = config.cacheDir
      stripBuild = config.command === 'build' && strip === true
      hot = config.command === 'serve' && config.server.hmr !== false
      entries.clear()
      for (const [file, names] of Object.entries(modules)) {
        if (isAbsolute(file) || !file.endsWith('.blasto') || /[?#]/.test(file)) {
          throw new Error(`Use a relative .blasto entry path: ${file}`)
        }
        const path = resolve(root, file)
        if (!inside(root, path) || await realpath(path) !== path) {
          throw new Error(`Blasto entry must stay inside the project without symlinks: ${file}`)
        }
        if (entries.has(path) || !Array.isArray(names) || !names.length ||
            names.some(name => typeof name !== 'string' || !/^[A-Za-z_]\w*$/.test(name)) ||
            new Set(names).size !== names.length) {
          throw new Error(`List each Blasto entry and function once, with plain function names: ${file}`)
        }
        entries.set(path, [...names])
      }
    },

    async load(id, options) {
      if (!id.endsWith('.blasto') || id.startsWith('\0')) return
      const path = resolve(id)
      const names = entries.get(path)
      if (!names) this.error(`Select public functions for ${id} in blasto({ modules: ... })`)
      if (options?.ssr) this.error('Import .blasto files in browser code only')
      if (await realpath(path) !== path) this.error('Blasto entries cannot be symlinks')

      await mkdir(cache, { recursive: true })
      // A unique directory also gives Vite fresh URLs after an edit.
      const dir = await mkdtemp(join(cache, 'blasto-'))
      builds.add(dir)
      const out = join(dir, 'browser')
      const args = ['build', path, '--emit=browser', '--release', '-o', out]
      for (const name of names) args.push('--function', name)
      const entry = JSON.stringify(relative(root, path).split(sep).join('/'))
      const reportFailure = [
        'state.failed = true',
        `window.dispatchEvent(new CustomEvent('blasto:error', { detail: ${entry} }))`,
      ]
      try {
        await run(compiler, args, { cwd: dirname(path) })
      } catch (error) {
        const message = error.stderr?.trim() || error.message
        if (!hot || hotErrors !== 'event') this.error(message)
        // Astro reloads the whole page on the save following a server error.
        // Report this edit locally. Never send compiler output to the page.
        this.warn(message)
        return [
          'if (import.meta.hot) import.meta.hot.accept()',
          'const state = import.meta.hot?.data',
          'if (!state?.api) throw new Error("Blasto compilation failed. Check the terminal.")',
          ...reportFailure,
          ...exportsFor(names, true),
        ].join('\n')
      }

      // Change only the new cache file, before Vite hashes its contents.
      if (stripBuild) {
        const path = join(out, 'program.wasm')
        await writeFile(path, stripSymbols(await readFile(path)))
      }
      if (declarations === true) await writeDeclaration(path, names, out)

      // Let Vite handle base paths, content hashes, and dev server URLs.
      const from = './' + relative(dirname(path), out).split(sep).join('/')
      const lines = [
        `import { Blasto } from ${JSON.stringify(from + '/blasto.mjs')}`,
        `import url from ${JSON.stringify(from + '/program.wasm?url&no-inline')}`,
      ]
      const load = loadTimeoutMs === undefined
        ? 'Blasto.load(url)'
        : `Blasto.load(url, { signal: AbortSignal.timeout(${loadTimeoutMs}) })`
      if (hot) {
        lines.push(
          'const state = import.meta.hot?.data ?? {}',
          'if (import.meta.hot) import.meta.hot.accept()',
        )
      }
      if (hot && hotErrors === 'event') {
        // A failed replacement can still export the functions backed by
        // state.api. On the first load the caller must handle the rejection.
        lines.push(
          'let api',
          'try {',
          `  api = await ${load}`,
          '} catch (error) {',
          '  if (!state.api) throw error',
          ...reportFailure.map(line => '  ' + line),
          '}',
        )
      } else {
        lines.push(`const api = await ${load}`)
      }
      if (hot) {
        // The adapter includes the exact Wasm signature, including integer
        // widths and nested fields. Only the Wasm changes for a new formula.
        const adapter = createHash('sha256').update(await readFile(join(out, 'blasto.mjs'))).digest('hex')
        lines.push(
          `const adapter = "${adapter}"`,
          // Keep old references on the last working API until the new load
          // succeeds. Never switch their argument or result types in place.
          'if (api && state.adapter && state.adapter !== adapter) {',
          '  location.reload()',
          '} else if (api) {',
          '  state.adapter = adapter',
          '  state.api = api',
          ...(hotErrors === 'event' ? [
            '  if (state.failed) {',
            '    state.failed = false',
            `    window.dispatchEvent(new CustomEvent('blasto:recovered', { detail: ${entry} }))`,
            '  }',
          ] : []),
          '}',
        )
      }
      lines.push(...exportsFor(names, hot))
      return lines.join('\n')
    },

    handleHotUpdate({ file, modules, server }) {
      if (!file.endsWith('.blasto')) return
      // Local imports can live beside the entry or in a child directory.
      const changed = new Set(modules)
      for (const path of entries.keys()) {
        if (!inside(dirname(path), file)) continue
        for (const mod of server.moduleGraph.getModulesByFile(path) ?? []) changed.add(mod)
      }
      return [...changed]
    },

    async closeBundle() {
      await Promise.all([...builds].map(dir => rm(dir, { recursive: true, force: true })))
      builds.clear()
    },
  }
}
