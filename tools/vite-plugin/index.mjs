import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { writeDeclaration } from './declarations.mjs'

const run = promisify(execFile)

function inside(root, file) {
  const path = relative(root, file)
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)
}

// Only the config can choose an executable, a source file or a public helper.
// Do not interpret a query string from the dev server as compiler arguments.
export default function blasto({ modules, compiler = 'blasto', declarations = false }) {
  const entries = new Map()
  const builds = new Set()
  let cache

  return {
    name: 'blasto',
    enforce: 'pre',

    async configResolved(config) {
      const root = await realpath(config.root)
      cache = config.cacheDir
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
      try {
        await run(compiler, args, { cwd: dirname(path) })
      } catch (error) {
        this.error(error.stderr?.trim() || error.message)
      }

      if (declarations === true) await writeDeclaration(path, names, out)

      // Let Vite handle base paths, content hashes, and dev server URLs.
      const from = './' + relative(dirname(path), out).split(sep).join('/')
      const lines = [
        `import { Blasto } from ${JSON.stringify(from + '/blasto.mjs')}`,
        `import url from ${JSON.stringify(from + '/program.wasm?url&no-inline')}`,
        'const api = await Blasto.load(url)',
      ]
      for (const [i, name] of names.entries()) {
        lines.push(`const fn${i} = api[${JSON.stringify(name)}]`, `export { fn${i} as ${name} }`)
      }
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
