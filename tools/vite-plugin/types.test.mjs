import assert from 'node:assert/strict'
import { link, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import ts from 'typescript'
import { build } from 'vite'
import blasto from './index.mjs'
import { writeDeclaration } from './declarations.mjs'

const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'

async function project(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'blasto types ')))
  t.after(() => rm(root, { recursive: true, force: true }))
  const entry = join(root, 'shop.blasto')
  const declaration = join(root, 'shop.d.blasto.ts')
  await writeFile(entry, `
    export function price(count: u32): u32 { return count * 4; }
    export function label(id: u64): u64 { return id; }
    export function hidden(): u8 { return 5; }
    function main(): void {}
  `)
  return { root, entry, declaration }
}

async function check(root, code) {
  const file = join(root, 'consumer.ts')
  await writeFile(file, code)
  const program = ts.createProgram([file], {
    strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, types: [],
    moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext,
    allowArbitraryExtensions: true, lib: ['lib.es2022.d.ts'],
  })
  const diagnostics = ts.getPreEmitDiagnostics(program)
  assert.deepEqual(diagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')), [])
}

test('Vite generates strict named imports on request and refreshes changed signatures', async t => {
  const { root, declaration, entry } = await project(t)
  await writeFile(join(root, 'index.html'), '<script type="module" src="./main.js"></script>')
  await writeFile(join(root, 'main.js'), "import { price } from './shop.blasto'; console.log(price(3))")
  const compile = declarations => build({
    root, configFile: false, logLevel: 'silent',
    plugins: [blasto({ compiler, modules: { 'shop.blasto': ['price', 'label'] }, declarations })],
  })
  await compile()
  await assert.rejects(readFile(declaration), { code: 'ENOENT' })
  await compile(true)
  await check(root, `
    import { price, label } from './shop.blasto'
    const total: number = price(3)
    const id: bigint = label(42n)
    // @ts-expect-error count must be numeric
    price('3')
    // @ts-expect-error u64 maps to bigint
    label(42)
    // @ts-expect-error an unselected export stays private
    import { hidden } from './shop.blasto'
    // @ts-expect-error the direct import has no loader
    import { Blasto } from './shop.blasto'
  `)
  await writeFile(entry, (await readFile(entry, 'utf8')).replace('count: u32): u32 { return count * 4;', 'count: string): string { return count;'))
  await compile(true)
  await check(root, `
    import { price } from './shop.blasto'
    const label: string = price('Tea')
    // @ts-expect-error the old signature no longer applies
    price(3)
  `)
})

// This shape also exercises the compiler's optional record prelude on builds
// where browser support for structured data is still under development.
const records = `interface BlastoRecord_Item {
  readonly "name": string;
}

interface BlastoRecord_Cart {
  readonly "items": ReadonlyArray<BlastoRecord_Item>;
}

export interface BlastoExports {
  readonly "cart": (arg0: BlastoRecord_Cart) => BlastoRecord_Cart;
}

export declare const Blasto: {
  readonly load: (source?: string | URL | WebAssembly.Module) => Promise<BlastoExports>;
};
`

test('preserves nested record types and readonly arrays without a browser runtime', async t => {
  const { root, entry } = await project(t)
  await writeFile(join(root, 'blasto.d.mts'), records)
  await writeDeclaration(entry, ['cart'], root)
  await check(root, `
    import { cart } from './shop.blasto'
    const result = cart({ items: [{ name: 'Tea' }] } as const)
    const item: string = result.items[0].name
    // @ts-expect-error invalid nested field
    cart({ items: [{ name: 123 }] })
    // @ts-expect-error readonly list
    result.items.push({ name: 'Milk' })
    // @ts-expect-error readonly property
    result.items[0].name = 'Coffee'
  `)
})

test('never overwrites handwritten, edited, hard-linked or symlinked files', async t => {
  const { root, entry, declaration } = await project(t)
  const emit = () => writeDeclaration(entry, ['cart'], root)
  await assert.rejects(emit(), /compiler that generates/)
  await writeFile(join(root, 'blasto.d.mts'), records)
  await writeFile(declaration, '// handwritten')
  await assert.rejects(emit(), /Refusing to replace/)
  assert.equal(await readFile(declaration, 'utf8'), '// handwritten')
  await rm(declaration)
  await emit()
  const original = await readFile(declaration, 'utf8')
  await writeFile(declaration, original + '// edited')
  await assert.rejects(emit(), /Refusing to replace/)
  assert.equal(await readFile(declaration, 'utf8'), original + '// edited')
  await rm(declaration)

  const target = join(root, 'other.ts')
  await writeFile(target, original)
  await link(target, declaration)
  await assert.rejects(emit(), /Refusing to replace/)
  await rm(declaration)
  await symlink(target, declaration)
  await assert.rejects(emit(), /Refusing to replace/)
  assert.equal(await readFile(target, 'utf8'), original)
})
