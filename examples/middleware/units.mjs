const name = '__Host-temperature-unit'

// Accept one exact preference. Fall back on malformed or ambiguous input.
// Keep the parser small by accepting only unquoted ASCII cookie pairs.
function preference(header) {
  if (!header || header.length > 1024) return 'celsius'
  const pairs = header.split(';')
  if (pairs.length > 16) return 'celsius'
  let found
  for (const pair of pairs) {
    const match = /^ *([A-Za-z0-9_.-]+)=([A-Za-z0-9_.=+\/-]*)$/.exec(pair)
    if (!match) return 'celsius'
    if (match[1] !== name) continue
    if (found || !['celsius', 'fahrenheit'].includes(match[2])) return 'celsius'
    found = match[2]
  }
  return found ?? 'celsius'
}

export function withUnits(routes) {
  return {
    async fetch(request, env, ctx) {
      // Only decorate successful replies. Leave routing, validation, errors,
      // preflight and the decision to share a response with Blasto.
      const response = await routes.fetch(request, env, ctx)
      if (response.status !== 200) return response
      const url = new URL(request.url)
      const origin = request.headers.get('Origin')
      if (url.protocol !== 'https:' || (origin !== null && origin !== url.origin)) return response

      const headers = new Headers(response.headers)
      if (request.method === 'POST' && url.pathname === '/units' && origin === url.origin) {
        const { unit } = await response.clone().json()
        if (unit !== 'fahrenheit' && unit !== 'celsius') return response
        headers.append('Set-Cookie',
          `${name}=${unit}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800`)
      } else if (request.method === 'GET' && url.pathname === '/temperature') {
        headers.set('Temperature-Unit', preference(request.headers.get('Cookie')))
        headers.append('Vary', 'Cookie')
      } else return response

      headers.set('Cache-Control', 'private, no-store')
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
    },
  }
}
