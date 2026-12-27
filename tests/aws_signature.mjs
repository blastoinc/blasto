// Check the signature of a request to AWS or Cloudflare R2 the way Amazon does.
import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'

// A made-up key.
export const secret = 'practice/secret+key'
const hash = data => createHash('sha256').update(data).digest('hex')
const hmac = (key, data) => createHmac('sha256', key).update(data).digest()
const encode = text => encodeURIComponent(text).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())

// Follow the steps in Amazon's guide to check a signature.
export function check(request, body) {
  const [start, ...rest] = request.headers.authorization.split(' ')
  assert.equal(start, 'AWS4-HMAC-SHA256')
  const { Credential, SignedHeaders: names, Signature: signature } = Object.fromEntries(rest.join('').split(',').map(part => part.split('=')))
  const [id, ...place] = Credential.split('/')
  const scope = place.join('/')
  assert.equal(id, 'PRACTICEID')
  for (const name of ['host', 'x-amz-date']) assert(names.split(';').includes(name), name)
  for (const name of Object.keys(request.headers)) if (name.startsWith('x-amz-') || name === 'content-md5') assert(names.split(';').includes(name), name)
  const [day, region, service, end] = scope.split('/')
  let [path, query = ''] = request.url.split('?')
  // Only S3 signs a path as it is sent.
  if (service !== 's3') path = path.split('/').map(encode).join('/')
  const claimed = request.headers['x-amz-content-sha256'] ?? hash(body)
  if (/^[0-9a-f]{64}$/.test(claimed)) assert.equal(claimed, hash(body), 'body')
  const lines = names.split(';').map(name => `${name}:${request.headers[name].trim().replace(/ +/g, ' ')}\n`).join('')
  const text = [request.method, path, query.split('&').sort().join('&'), lines, names, claimed].join('\n')
  const key = scope.split('/').reduce(hmac, 'AWS4' + secret)
  const time = request.headers['x-amz-date']
  assert.equal(signature, hmac(key, `AWS4-HMAC-SHA256\n${time}\n${scope}\n${hash(text)}`).toString('hex'), 'signature')
  assert(time.startsWith(day) && end === 'aws4_request')
  return { region, service }
}
