// Shared by the native server, CGI and generated Worker tests.
import assert from 'node:assert/strict'

export const methodRoutes = `
@GET("/cart") function cartSize(): u8 { return 1; }
@PUT("/item") function replaceItem(): u8 { return 2; }
@POST("/cart", "size", n >= 1 && n <= 4)
function addItem(n: u8): u8 { return n + 1; }
@PATCH("/cart") function changeItem(): u8 { return 3; }
@DELETE("/cart") function removeItem(): string { return "removed"; }
@HEAD("/cart") function checkCart(n: u8): u8 { return 8 / n; }
@OPTIONS("/cart") function cartOptions(): u8 { return 6; }
`

export async function checkMethods(send) {
  const allowed = 'GET, POST, PATCH, DELETE, HEAD, OPTIONS'
  const invalid = { error: 'invalid_request' }
  for (const [method, path, status, expected, allow = null, body] of [
    ['GET', '/cart', 200, { result: 1 }],
    ['POST', '/cart?n=4', 200, { size: 5 }],
    ['POST', '/cart?n=0', 400, invalid],
    ['POST', '/cart?n=2&n=3', 400, invalid],
    ['POST', '/cart?n=2', 400, invalid, null, '{}'],
    ['PATCH', '/cart', 200, { result: 3 }],
    ['DELETE', '/cart', 200, { result: 'removed' }],
    ['PUT', '/item', 200, { result: 2 }],
    ['PUT', '/cart', 405, { error: 'method_not_allowed' }, allowed],
    ['OPTIONS', '/cart', 200, { result: 6 }, allowed],
    ['OPTIONS', '/item', 405, { error: 'method_not_allowed' }, 'PUT'],
    ['HEAD', '/cart?n=1', 200],
    ['HEAD', '/cart', 400],
    ['HEAD', '/cart?n=0', 500],
    ['HEAD', '/missing', 404],
    ['HEAD', '/item', 405, undefined, 'PUT'],
  ]) {
    const response = await send(path, { method, body })
    const text = await response.text()
    assert.equal(response.status, status, `${method} ${path}: ${text}`)
    assert.equal(response.headers.get('allow'), allow)
    assert.equal(response.headers.has('access-control-allow-origin'), false)
    if (method === 'HEAD') assert.equal(text, '')
    else assert.deepEqual(JSON.parse(text), expected)
  }
}
