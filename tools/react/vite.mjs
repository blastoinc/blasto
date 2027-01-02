// Node-only Vite preset. The React runtime entry never imports build tools.
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { version } from 'vite'
import blasto from '@blasto/vite-plugin'

export default function blastoReact({
  modules, compiler, stripSymbols, loadTimeoutMs, hotErrors, project = 'tsconfig.json',
}) {
  let config
  return [
    blasto({ modules, compiler, stripSymbols, loadTimeoutMs, hotErrors, declarations: true }),
    {
      name: 'blasto-react',
      config() {
        const transform = version.startsWith('7.')
          ? { esbuild: { jsx: 'automatic', jsxImportSource: 'react' } }
          : { oxc: { jsx: { runtime: 'automatic', importSource: 'react' } } }
        return { ...transform, build: { target: 'esnext' } }
      },
      configResolved(resolved) {
        if (resolved.build.ssr) throw new Error('Use blastoReact for a client build only')
        config = resolved
      },
      // All .blasto imports have now generated their declarations. Check
      // before Vite writes any assets, including on a first build.
      async buildEnd(error) {
        if (error || config.command !== 'build') return
        const { root } = config
        const { default: ts } = await import('typescript')
        const host = {
          getCurrentDirectory: () => root,
          getCanonicalFileName: name => name,
          getNewLine: () => '\n',
        }
        const check = diagnostics => {
          if (diagnostics.length) this.error(ts.formatDiagnostics(diagnostics, host))
        }
        const file = resolve(root, project)
        const source = ts.readConfigFile(file, ts.sys.readFile)
        if (source.error) check([source.error])
        const parsed = ts.parseJsonConfigFileContent(source.config, ts.sys, dirname(file), {
          strict: true, allowJs: true, checkJs: true, noCheck: false, noEmit: true,
          jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'react', allowArbitraryExtensions: true,
        }, file)
        check(parsed.errors)
        const files = new Set(parsed.fileNames)
        // Vite may import a component outside the tsconfig include glob.
        for (const id of this.getModuleIds()) {
          if (!isAbsolute(id) || !/\.[jt]sx$/.test(id)) continue
          const path = relative(root, id)
          if (!isAbsolute(path) && !path.startsWith('..') && !path.split(/[\\/]/).includes('node_modules')) {
            files.add(id)
          }
        }
        const program = ts.createProgram([...files], parsed.options)
        check(ts.getPreEmitDiagnostics(program))
      },
    },
  ]
}
