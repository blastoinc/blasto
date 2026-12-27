// A small Worker that runs four Blasto programs. Each program makes its own
// calls. This file only passes inputs in and sends the printed text back.
import menu from './build/menu/program.wasm'
import { run as runMenu } from './build/menu/host.mjs'
import note from './build/note/program.wasm'
import { run as runNote } from './build/note/host.mjs'
import order from './build/order/program.wasm'
import { run as runOrder } from './build/order/host.mjs'
import live from './build/live/program.wasm'
import { stream as streamLive } from './build/live/host.mjs'

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    const route = `${request.method} ${pathname}`
    try {
      if (route === 'GET /menu') return new Response(await runMenu(menu, [env.CAFE_URL + '/drink']))
      if (route === 'GET /live') return new Response(streamLive(live, [env.CAFE_URL + '/slow']))
      if (route === 'POST /note') {
        return new Response(await runNote(note, [await request.text()], { KV: env.KV }))
      }
      if (route === 'POST /order') {
        const { CAFE_TOKEN } = env
        const args = [env.CAFE_URL + '/orders', await request.text()]
        return new Response(await runOrder(order, args, { CAFE_TOKEN }))
      }
      return new Response('Not found', { status: 404 })
    } catch {
      return new Response('Something went wrong', { status: 500 })
    }
  },
}
