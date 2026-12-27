// A small Worker that runs two Blasto programs. Each program talks to MySQL
// itself. This file only passes inputs in and sends the printed text back.
import menu from './build/menu/program.wasm'
import { run as runMenu } from './build/menu/host.mjs'
import buy from './build/buy/program.wasm'
import { run as runBuy } from './build/buy/host.mjs'

export default {
  async fetch(request, { HYPERDRIVE }) {
    const { pathname } = new URL(request.url)
    const route = `${request.method} ${pathname}`
    try {
      if (route === 'GET /menu') return new Response(await runMenu(menu, [], { HYPERDRIVE }))
      if (route === 'POST /buy') {
        return new Response(await runBuy(buy, [await request.text()], { HYPERDRIVE }))
      }
      return new Response('Not found', { status: 404 })
    } catch {
      return new Response('Something went wrong', { status: 500 })
    }
  },
}
