import 'server-only'
import { Blasto } from '@tour/seating'

async function load() {
  if (process.env.NODE_ENV === 'development') {
    // The dev server watches this import. Production loads the packaged Wasm.
    const { default: bytes } = await import('../../../browser/client/rows.blasto')
    return Blasto.load(await WebAssembly.compile(bytes))
  }
  return Blasto.load()
}

// Share the compiled module. A call still gets its own Wasm instance.
let modulePromise

export async function seating(guests) {
  modulePromise ??= load().catch(error => {
    modulePromise = undefined
    throw error
  })
  return (await modulePromise).seating(guests)
}
