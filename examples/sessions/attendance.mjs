// A server-side Fetch handler. The existing host authenticates the session.
// Only the current class assignment and permission enter the calculation.
export function attendance({ origin, verifySession, rules, readCount }) {
  if (new URL(origin).origin !== origin || !origin.startsWith('https://')) {
    throw new TypeError('Configure an exact HTTPS origin')
  }

  function reply(status, body) {
    return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
  }

  return async request => {
    const url = new URL(request.url)
    const match = /^\/classes\/([1-9][0-9]{0,9})\/attendance$/.exec(url.pathname)
    if (url.origin !== origin || !match || url.search || Number(match[1]) > 4294967295) {
      return reply(404, { error: 'Unknown class route' })
    }
    if (request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { Allow: 'GET', 'Cache-Control': 'no-store' } })
    }
    const caller = request.headers.get('Origin')
    if (caller !== null && caller !== origin) return reply(403, { error: 'Forbidden' })

    try {
      // Resolve the session and current permission on every request. Never
      // reuse the last caller's result, even when the host cannot respond.
      const session = await verifySession(request)
      if (!session || !Number.isSafeInteger(session.expiresAt) || session.expiresAt <= Date.now()) {
        return reply(401, { error: 'Sign in again' })
      }
      const id = Number(match[1])
      if (rules.mayRead(session.teaches, session.assigned, id) !== true) {
        return reply(403, { error: 'Forbidden' })
      }
      const count = await readCount(id)
      if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid count')
      return reply(200, { count })
    } catch {
      return reply(503, { error: 'Attendance unavailable' })
    }
  }
}
