// Send the same raw query strings through HTTP, CGI and the local Worker.
import assert from 'node:assert/strict'

// Deliberately list the limits in a different order from the parameters.
export const pageRoute = `
@GET("/v2/page", "label", term.bytes() <= 8, size >= 1 && size <= 20, page >= 1 && page <= 3)
export function pageLabel(page: u16, term: string, size: u8): string {
    const first = (u32(page) - 1) * u32(size) + 1;
    return term + " #" + first.toString();
}
`

export const searchRoute = pageRoute + `
@GET("/search", "term", term.bytes() <= 8)
function search(page: u8, term: string): string {
    return term;
}
`

export async function checkSearch(send) {
  for (const [query, label] of [
    ['page=1&term=Tea&size=1', 'Tea #1'],
    ['term=' + encodeURIComponent('🍵🍵') + '&size=20&page=3', '🍵🍵 #41'],
    ['page=0&term=Tea&size=1'], ['page=4&term=Tea&size=1'],
    ['page=2&term=Tea&size=0'], ['page=2&term=Tea&size=21'],
    ['page=2&term=123456789&size=1'], ['page=1&term=%0A&size=1'],
    ['page=2&term=Tea'], ['page=2&term=Tea&size=1&size=2'],
    ['page=2&term=Tea&size=5', 'Tea #6'],
  ]) {
    const response = await send('/v2/page?' + query, { method: 'GET' })
    assert.equal(response.status, label ? 200 : 400, query)
    assert.deepEqual(await response.json(), label ? { label } : { error: 'invalid_request' }, query)
  }

  for (const [query, term] of [
    ['page=1&term=Tea+room', 'Tea room'],
    ['term=Tea%20room&page=255', 'Tea room'],
    ['page=01&term=%2b%26%3D%25', '+&=%'],
    ['page=0&term=%2526', '%26'],
    ['page=0&term=', ''],
    ['page=0&term=0', '0'],
    ['page=0&term=--std', '--std'],
    ['page=0&term=%EF%BB%BF', '\uFEFF'],
    ['page=0&term=' + encodeURIComponent('🍵🍵'), '🍵🍵'],
    ['page=0&term=' + encodeURIComponent('é'.repeat(4)), 'é'.repeat(4)],
    ['page=0&term=%00'], ['page=0&term=%0a'], ['page=0&term=%C2%85'],
    ['page=0&term=%ED%A0%80'], ['page=0&term=%c0%80'], ['page=0&term=%80'],
    ['page=0&term=%'], ['page=0&term=%A'], ['page=0&term=%xy'],
    ['page=0&term=A=B'], ['page=0&term=123456789'],
    ['page=0&term=' + encodeURIComponent('🍵🍵a')],
    ['page=0&term=abc&term=def'], ['page=0&term=&term='],
    ['page=0&term=abc&x=2'], ['page=0&%74erm=a'], ['page=0&term'],
    ['page=0'], ['term=x'], ['page=%31&term=x'], ['page=256&term=x'],
    ['term=ok&page=1', 'ok'],
  ]) {
    const response = await send('/search?' + query, { method: 'GET' })
    const valid = term !== undefined
    assert.equal(response.status, valid ? 200 : 400, query)
    assert.deepEqual(await response.json(), valid ? { term } : { error: 'invalid_request' }, query)
  }
}
