import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { rollup } from 'rollup'

async function bundlePage(input, source, names) {
  // Generate only aliases from the explicit allowlist. Rollup decides which
  // ones stay live after following imports and re-exports across the page.
  const loader = 'blasto:loader'
  const bundle = await rollup({
    input,
    plugins: [{
      name: 'blasto-browser-size',
      resolveDynamicImport() {
        this.error('Use static imports in this browser build')
      },
      resolveId(id, importer) {
        if (!importer) return
        if (importer === source && id === loader) {
          return { id, external: true, moduleSideEffects: false }
        }
        if (!id.startsWith('./') && !id.startsWith('../')) this.error('Use relative imports')
        if (id.endsWith('.blasto')) {
          if (resolve(dirname(importer), id) !== source) this.error('Only import the configured Blasto file')
          return source
        }
        if (!/\.m?js$/.test(id)) this.error('Import a local .js, .mjs or .blasto file')
      },
      load(id) {
        if (id !== source) return
        const lines = [
          `import { Blasto } from '${loader}'`,
          'const api = await Blasto.load()',
        ]
        for (const [i, name] of names.entries()) {
          lines.push(`const fn${i} = (...args) => api[${JSON.stringify(name)}](...args)`,
            `export { fn${i} as ${name} }`)
        }
        return { code: lines.join('\n'), moduleSideEffects: false }
      },
    }],
  })
  try {
    const { output } = await bundle.generate({ format: 'es', paths: { [loader]: './blasto.mjs' } })
    const [page] = output
    if (output.length !== 1 || page.type !== 'chunk') throw new Error('Expected one browser entry')
    const used = page.modules[source]?.renderedExports ?? []
    const functions = names.filter(name => used.includes(name))
    if ((functions.length > 0) !== page.imports.includes('./blasto.mjs')) {
      throw new Error('Bundled imports do not match the selected Blasto functions')
    }
    return { code: page.code, functions }
  } finally {
    await bundle.close()
  }
}

// Keep every instruction, import and application section byte for byte.
// Read section lengths only after the JS engine has validated the module.
function stripSymbols(bytes) {
  const original = new WebAssembly.Module(bytes)
  const parts = [bytes.subarray(0, 8)]
  let offset = 8
  function length() {
    let size = 0
    for (let shift = 0; shift <= 28; shift += 7) {
      const byte = bytes[offset++]
      size += (byte & 127) * 2 ** shift
      if (byte < 128) return size
    }
    throw new Error('Invalid WebAssembly length')
  }
  while (offset < bytes.length) {
    const start = offset
    const section = bytes[offset++]
    const size = length()
    const end = offset + size
    let keep = true
    if (section === 0) {
      const count = length()
      const name = bytes.toString('utf8', offset, offset + count)
      keep = name !== 'name' && name !== 'producers'
    }
    if (keep) parts.push(bytes.subarray(start, end))
    offset = end
  }
  const stripped = Buffer.concat(parts)
  const before = WebAssembly.Module.customSections(original, 'blasto.browser.v1')
  const after = WebAssembly.Module.customSections(new WebAssembly.Module(stripped), 'blasto.browser.v1')
  if (before.length !== 1 || after.length !== 1 || !Buffer.from(before[0]).equals(Buffer.from(after[0]))) {
    throw new Error('Expected one unchanged Blasto browser signature')
  }
  return stripped
}

async function build() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      function: { type: 'string', multiple: true },
      out: { type: 'string', short: 'o' },
      'max-wasm-bytes': { type: 'string' },
    },
  })
  const names = values.function ?? []
  if (positionals.length !== 2 || !/\.m?js$/.test(positionals[0]) ||
      !positionals[1].endsWith('.blasto') || !values.out || !names.length) {
    throw new Error('Usage: node build.mjs page.mjs source.blasto --function name [--function name] -o new-folder [--max-wasm-bytes N]')
  }
  if (names.length > 64 || names.some(name => !/^[A-Za-z_]\w*$/.test(name)) || new Set(names).size !== names.length) {
    throw new Error('Choose up to 64 different plain function names')
  }
  const limit = values['max-wasm-bytes']
  if (limit !== undefined && (!/^\d+$/.test(limit) || !Number.isSafeInteger(Number(limit)))) {
    throw new Error('Use a nonnegative whole number of Wasm bytes')
  }
  const [input, source] = await Promise.all(positionals.map(file => realpath(file)))
  const { code, functions } = await bundlePage(input, source, names)
  const files = new Map([['main.mjs', code]])
  const report = { functions, releaseBytes: 0, wasmBytes: 0, gzipBytes: 0 }
  if (functions.length) {
    const temp = await mkdtemp(join(tmpdir(), 'blasto-size-'))
    try {
      const kit = join(temp, 'kit')
      execFileSync(process.env.BLASTO || 'blasto', [
        'build', source, '--emit=browser', '--release',
        ...functions.flatMap(name => ['--function', name]), '-o', kit,
      ], { stdio: ['ignore', 'ignore', 'inherit'] })
      const release = await readFile(join(kit, 'program.wasm'))
      const wasm = stripSymbols(release)
      report.releaseBytes = release.length
      report.wasmBytes = wasm.length
      report.gzipBytes = gzipSync(wasm).length
      files.set('program.wasm', wasm)
      files.set('blasto.mjs', await readFile(join(kit, 'blasto.mjs')))
    } finally {
      await rm(temp, { recursive: true, force: true })
    }
  }
  if (limit !== undefined && report.wasmBytes > Number(limit)) {
    throw new Error(`Wasm size ${report.wasmBytes} bytes exceeds the limit of ${limit}`)
  }
  await mkdir(values.out)
  for (const [name, data] of files) await writeFile(join(values.out, name), data, { flag: 'wx' })
  console.log(JSON.stringify(report))
}

build().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
