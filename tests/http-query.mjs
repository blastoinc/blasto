// Send the same raw query strings through HTTP, CGI and the local Worker.
import assert from 'node:assert/strict'

export const searchRoute = `
@GET("/search", "term", term.bytes() <= 8)
function search(page: u8, term: string): string {
    return term;
}
`

export async function checkSearch(send) {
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
