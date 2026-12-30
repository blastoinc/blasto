import assert from 'node:assert/strict'

const site = 'https://example.test'
const dev = 'http://localhost:5173'
export const corsFlags = ['--cors-origin', site, '--cors-origin', dev]

// An explicit OPTIONS handler exists on /cart. Returning a 204 or a refusal
// here must bypass that handler. An ordinary OPTIONS must still call it.
export async function checkCors(send) {
  const allowOrigin = 'access-control-allow-origin'
  const allowMethods = 'access-control-allow-methods'
  const allowHeaders = 'access-control-allow-headers'
  const method = 'access-control-request-method'
  const headers = 'access-control-request-headers'
  async function request(path, init, status, expected) {
    const response = await send(path, init)
    assert.equal(response.status, status, JSON.stringify([path, init, await response.clone().text()]))
    assert.equal(response.headers.get(allowOrigin), expected ?? null)
    assert.equal(response.headers.has('access-control-allow-credentials'), false)
    assert.equal(response.headers.has('access-control-allow-private-network'), false)
    assert.equal(response.headers.get('vary'), init.method === 'OPTIONS'
      ? 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers' : 'Origin')
    if (status !== 204) {
      assert.equal(response.headers.has(allowMethods), false)
      assert.equal(response.headers.has(allowHeaders), false)
    }
    return response
  }
  for (const origin of [site, dev]) {
    await request('/cart', { method: 'GET', headers: { origin } }, 200, origin)
    await request('/cart', { method: 'POST', headers: { origin } }, 400, origin)
    await request('/cart?n=1', { method: 'HEAD', headers: { origin } }, 200, origin)
    const reply = await request('/orders?price=2', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: '{"count":2,"paid":false,"tags":[],"fee":null}',
    }, 200, origin)
    assert.deepEqual(await reply.json(), { receipt: { name: 'Guest', total: 4 } })
  }
  for (const fields of [
    {}, { origin: 'null' }, { origin: '*' }, { origin: site + '.invalid' },
    { origin: site + ':443' }, { origin: site + ', ' + dev },
    { origin: site, cookie: 'example=1' }, { origin: site, authorization: 'example' },
  ]) await request('/cart', { method: 'GET', headers: fields }, 200)
  await request('/item', { method: 'GET', headers: { origin: site } }, 405)
  await request('/missing', { method: 'GET', headers: { origin: site } }, 404)
  const options = await request('/cart', { method: 'OPTIONS', headers: { origin: site } }, 200, site)
  assert.deepEqual(await options.json(), { result: 6 })

  const preflight = (path, fields, status) => request(path,
    { method: 'OPTIONS', headers: { origin: site, ...fields } }, status, status === 204 ? site : undefined)
  const plain = await preflight('/cart', { [method]: 'DELETE' }, 204)
  assert.equal(await plain.text(), '')
  assert.equal(plain.headers.get(allowMethods), 'DELETE')
  assert.equal(plain.headers.has(allowHeaders), false)
  const typed = await preflight('/orders?price=2', { [method]: 'POST', [headers]: 'content-type' }, 204)
  assert.equal(typed.headers.get(allowMethods), 'POST')
  assert.equal(typed.headers.get(allowHeaders), 'Content-Type')
  await preflight('/cart', { [method]: 'PUT' }, 405)
  await preflight('/cart', { [method]: 'get' }, 405)
  await preflight('/missing', { [method]: 'GET' }, 404)
  for (const fields of [
    { origin: 'null' }, { origin: site + '.invalid' }, { [headers]: 'Content-Type' },
    { [headers]: 'Authorization' }, { [headers]: '*' }, { 'access-control-request-private-network': 'true' },
  ]) await preflight('/cart', { [method]: 'POST', ...fields }, 403)
  await preflight('/orders', { [method]: 'POST', [headers]: 'content-type, x-extra' }, 403)
  await preflight('/orders', { [headers]: 'content-type' }, 403)
  await request('/cart', { method: 'OPTIONS', headers: { [method]: 'DELETE' } }, 403)
  await request('/cart', { method: 'OPTIONS', headers: { origin: site, [method]: 'GET' }, body: 'x' }, 403)
}
