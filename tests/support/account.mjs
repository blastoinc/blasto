// Make the locked text that blasto:oauth gives a program after a sign-in.
import { createCipheriv, randomBytes } from 'node:crypto'

const key = randomBytes(32)
export const OAUTH_KEY = key.toString('base64')

export function account(service, token) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  const text = cipher.update(JSON.stringify({ kind: 'account', service, token }))
  return Buffer.concat([nonce, text, cipher.final(), cipher.getAuthTag()]).toString('base64')
}
