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

// The page supplies a string, an array for repeated keys or undefined.
export async function seating(value = '4') {
  if (typeof value !== 'string' || !/^[1-8]$/.test(value)) {
    return { status: 400, error: 'Enter one number from 1 to 8.' }
  }
  const guests = Number(value)
  modulePromise ??= load().catch(error => {
    modulePromise = undefined
    if (process.env.NODE_ENV !== 'production') throw error
    console.error('Could not load the seating rule. Check the server package and program.wasm.')
    return null
  })
  // Only a failed load offers a retry. Let errors in the calculation surface.
  const rule = await modulePromise
  if (rule === null) return { status: 503, guests, error: 'Seating unavailable. Try again.' }
  return { status: 200, guests, rows: rule.seating(guests) }
}
