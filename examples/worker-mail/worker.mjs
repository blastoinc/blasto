// A small Worker that runs one Blasto program. The program sends the email.
// This file only passes the drink in and sends the printed text back.
import ready from './build/ready/program.wasm'
import { run } from './build/ready/host.mjs'

export default {
  async fetch(request, { CUSTOMER, SMTP_URL, SMTP_USER, SMTP_PASSWORD }) {
    const { pathname } = new URL(request.url)
    if (request.method !== 'POST' || pathname !== '/ready') return new Response('Not found', { status: 404 })
    try {
      const args = [CUSTOMER, await request.text()]
      return new Response(await run(ready, args, { SMTP_URL, SMTP_USER, SMTP_PASSWORD }))
    } catch {
      return new Response('Something went wrong', { status: 500 })
    }
  },
}
