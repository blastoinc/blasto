# blasto:crypto

Hash, lock, sign and encode text, and make random values.

Example: `sha256Bytes(Bytes.fromString("Tea"))`

Native: yes. Workers: yes. WASI: no. Browser: no.

## sha256Bytes

`sha256Bytes(data: bytes): string`

Return the SHA-256 fingerprint of raw bytes as lowercase hex.

Example: `sha256Bytes(Bytes.fromString("Tea"))`

## sha256

`sha256(text: string): string`

Return a SHA-256 fingerprint as 64 lowercase hex digits.

Example: `sha256("Tea")`

## sha512

`sha512(text: string): string`

Return a SHA-512 fingerprint as 128 lowercase hex digits.

Example: `sha512("Tea")`

## hmacSha256

`hmacSha256(text: string): string`

Return an HMAC-SHA256 code as 64 lowercase hex digits.

Example: `hmacSha256("Tea", { keyEnv: "NOTE_KEY" })`

## verifyHmacSha256

`verifyHmacSha256(text: string, code: string): boolean`

Return true if the HMAC matches and false if not.

Example: `verifyHmacSha256("Tea", hmacSha256("Tea", { keyEnv: "NOTE_KEY" }), { keyEnv: "NOTE_KEY" })`

## hmacSha1

`hmacSha1(text: string): string`

Return an HMAC-SHA1 code as 40 lowercase hex digits, for services that still use it.

Example: `hmacSha1("Tea", { keyEnv: "NOTE_KEY" })`

## verifyHmacSha1

`verifyHmacSha1(text: string, code: string): boolean`

Return true if the HMAC-SHA1 code matches and false if not.

Example: `verifyHmacSha1("Tea", hmacSha1("Tea", { keyEnv: "NOTE_KEY" }), { keyEnv: "NOTE_KEY" })`

## verifyEd25519

`verifyEd25519(text: string, signature: string, publicKey: string): boolean`

Return true if an Ed25519 signature matches the text and the public key, and false if not.

Example: `verifyEd25519("Tea", hexEncode("a signature has exactly sixty-four bytes, so this one has as many"), hexEncode("a public key has thirty-two bytes"))`

## signJwt

`signJwt(claimsJson: string, keyId: string): string`

Sign a token with a private key and return it. Add a key ID, or empty text for none.

Example: `signJwt("{\"exp\":1900000000}", "key-1", { keyEnv: "SIGNING_KEY" })`

## verifyJwt

`verifyJwt(token: string, keysJson: string, issuer: string, audience: string): string`

Check a sign-in token against public keys, an issuer and an audience, and return its claims as JSON.

Example: `verifyJwt("token", "{}", "https://login.example", "cafe")`

## encrypt

`encrypt(plaintext: string): string`

Lock text with AES-GCM and return base64.

Example: `encrypt("No nuts, please", { keyEnv: "NOTE_KEY" })`

## decrypt

`decrypt(encrypted: string): string`

Open text locked by encrypt. Fail if the text or key is wrong.

Example: `decrypt(encrypt("Tea", { keyEnv: "NOTE_KEY" }), { keyEnv: "NOTE_KEY" })`

## hashPassword

`hashPassword(password: string): string`

Return an Argon2id password hash. Native programs and servers only.

Example: `hashPassword("mint tea at noon")`

## verifyPassword

`verifyPassword(password: string, hash: string): boolean`

Return true if the password matches the saved hash. Native programs and servers only.

Example: `verifyPassword("mint tea at noon", hashPassword("mint tea at noon"))`

## randomBytes

`randomBytes(count: u32): string`

Return random bytes as lowercase hex, two digits for each byte.

Example: `randomBytes(8)`

## randomUuid

`randomUuid(): string`

Return a random version 4 ID.

Example: `randomUuid()`

## base64Encode

`base64Encode(text: string): string`

Encode text as base64.

Example: `base64Encode("Tea")`

## base64Decode

`base64Decode(encoded: string): string`

Decode base64 text.

Example: `base64Decode("VGVh")`

## base64UrlEncode

`base64UrlEncode(text: string): string`

Encode text as web-safe base64.

Example: `base64UrlEncode("Tea")`

## base64UrlDecode

`base64UrlDecode(encoded: string): string`

Decode web-safe base64 text.

Example: `base64UrlDecode("VGVh")`

## hexEncode

`hexEncode(text: string): string`

Encode text as lowercase hex.

Example: `hexEncode("Tea")`

## hexDecode

`hexDecode(encoded: string): string`

Decode hex text.

Example: `hexDecode("546561")`
