// Run the same wire values and invalid shapes against native HTTP, CGI and WASI.
import assert from 'node:assert/strict'

export const jsonRoutes = `
interface Order { note?: string; count: u8; paid: boolean; tags: string[]; fee: i16 | null; }
interface Receipt { name: string; total: u32; }

@POST("/orders", "receipt", price >= 1 && price <= 100)
function buy(price: u32, order: Order): Receipt {
    return { name: order.note ?? "Guest", total: price * u32(order.count) };
}
@PUT("/orders", "order") function save(order: Order): Order { return order; }
@PATCH("/orders") function change(order: Order): string { return order.note ?? "0"; }
@GET("/orders") function exampleOrder(): Receipt { return { name: "Guest", total: 0 }; }
`

export function checkJsonSchema(paths) {
  const { get, post, put, patch } = paths['/orders']
  assert.equal(get.requestBody, undefined)
  assert.deepEqual(post.parameters.map(p => p.name), ['price'])
  const schema = post.requestBody.content['application/json'].schema
  assert.equal(post.requestBody.required, true)
  assert.equal(schema.additionalProperties, false)
  assert.deepEqual(schema.required, ['count', 'paid', 'tags', 'fee'])
  assert.deepEqual(schema.properties.count, { type: 'integer', minimum: 0, maximum: 255 })
  assert.deepEqual(schema.properties.fee.anyOf, [
    { type: 'integer', minimum: -32768, maximum: 32767 }, { type: 'null' },
  ])
  assert.deepEqual(schema.properties.tags, { type: 'array', maxItems: 1024, items: { type: 'string' } })
  const result = op => op.responses[200].content['application/json'].schema.properties
  assert.deepEqual(result(put).order, schema)
  assert.deepEqual(result(post).receipt, result(get).result)
  assert.deepEqual(result(patch).result, { type: 'string' })
  assert.deepEqual(Object.keys(post.responses), ['200', '400', '413', '415', '500'])
}

export async function checkJson(send) {
  const order = { count: 2, paid: false, tags: ['Tea', 'é'], fee: null }
  const full = { ...order, note: 'Tea "α"\n', fee: -2 }
  const valid = JSON.stringify(order)
  const invalid = { error: 'invalid_request' }
  const unsupported = { error: 'unsupported_media_type' }
  async function check(method, path, body, status, answer, type = 'application/json', encoding) {
    const headers = { 'content-type': type }
    if (encoding) headers['content-encoding'] = encoding
    const response = await send(path, { method, body, headers })
    const text = await response.text()
    assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 120)}`)
    assert.deepEqual(JSON.parse(text), answer)
  }
  await check('GET', '/orders', undefined, 200, { result: { name: 'Guest', total: 0 } })
  await check('POST', '/orders?price=5', JSON.stringify(full), 200,
    { receipt: { name: full.note, total: 10 } }, 'Application/JSON; charset=UTF-8')
  await check('POST', '/orders?price=0', valid, 400, invalid)
  await check('PUT', '/orders', valid, 200, { order })
  await check('PUT', '/orders', JSON.stringify(full), 200, { order: full })
  await check('PATCH', '/orders', valid, 200, { result: '0' })
  for (const body of [
    '', '{', 'null', '[]', '{}', valid + 'garbage', valid + '\0',
    valid.replace('2', '256'), valid.replace('false', '0'), valid.replace('null', '3.5'),
    valid.replace('"Tea"', 'false'), valid.replace(',"fee":null', ''),
    valid.replace('{', '{"note":null,'), valid.replace('{', '{"count":2,'),
    valid.replace('{', '{"\\u0063ount":2,'), valid.replace('{', '{"unknown":"private",'),
    JSON.stringify({ ...order, tags: Array(1025).fill('') }),
    Buffer.concat([Buffer.from(valid), Buffer.from([0xff])]),
  ]) await check('PUT', '/orders', body, 400, invalid)
  for (const type of ['text/plain', 'application/jsonp', 'application/json; charset=latin1']) {
    await check('PUT', '/orders', valid, 415, unsupported, type)
  }
  await check('PUT', '/orders', valid, 415, unsupported, 'application/json', 'gzip')
  const exact = valid + ' '.repeat(1024 * 1024 - Buffer.byteLength(valid))
  await check('PATCH', '/orders', exact, 200, { result: '0' })
  await check('PATCH', '/orders', exact + ' ', 413, { error: 'body_too_large' })
  await check('PUT', '/orders', valid, 200, { order })
}
