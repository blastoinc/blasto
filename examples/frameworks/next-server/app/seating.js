import 'server-only'
import { Blasto } from '@tour/seating'

// Share the compiled module. A call still gets its own Wasm instance.
let modulePromise

export async function seating(guests) {
  modulePromise ??= Blasto.load().catch(error => {
    modulePromise = undefined
    throw error
  })
  return (await modulePromise).seating(guests)
}
