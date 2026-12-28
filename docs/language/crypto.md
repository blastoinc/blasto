# Hashes, encryption and random values

**Source preview.** A customer leaves a private note with an order. Lock it before you save it, and only a program with your key can read it. `blasto:crypto` does this, and it also signs messages, protects passwords and makes values that nobody can guess.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Lock a note

Save this program as `note.blasto`. It locks a note, then opens it again.

```text
import { encrypt, decrypt } from "blasto:crypto";

function main(): void {
    const locked = encrypt("No nuts, please", { keyEnv: "NOTE_KEY" });
    console.log(decrypt(locked, { keyEnv: "NOTE_KEY" }));
}
```

Build it. Make a key once with `openssl`, then run the program.

```sh
target/release/blasto build note.blasto -o note
export NOTE_KEY="$(openssl rand -base64 32)"
./note
```

It prints the note.

```text
No nuts, please
```

The first build downloads Rust packages and can take a few minutes. No AI is involved.

Print `locked` to see what you would save. It looks like random letters, and it is different each time, even for the same note. If someone changes it, `decrypt` fails instead of returning a damaged note.

Keep the key somewhere safe. Without it, nobody can open the note, including you.

## Keep the key out of the code

`keyEnv` is the name of an environment variable, never the key itself. The program reads the key when it runs. These functions need one: `encrypt`, `decrypt`, `signJwt` and the four with `Hmac` or `hmac` in their name. The compiler stops if you leave `keyEnv` out. It also stops if the text does not look like a variable name, and it does not repeat what you typed.

- `encrypt` and `decrypt` need a key of exactly 32 bytes. Write it in base64, as above, or as 64 hex digits from `openssl rand -hex 32`.
- The HMAC functions use the variable's text as it is. Use at least 32 random characters, or the secret that a service gave you.
- `signJwt` needs a [private key file](#sign-a-token), pasted whole.

Use a different key for each job.

## Protect a password

Never save a password. Save its hash, which is a kind of fingerprint. You can check a password against it, but you cannot turn it back into the password.

```text
import { hashPassword, verifyPassword } from "blasto:crypto";

function main(): void {
    const saved = hashPassword("mint tea at noon");
    console.log(verifyPassword("mint tea at noon", saved));
    console.log(verifyPassword("black coffee", saved));
}
```

It prints `true`, then `false`. Both are text, so compare the answer with `=== "true"`.

The hash uses Argon2id, which is slow on purpose. That makes guessing expensive. Each hash also contains its own random salt, so two people with the same password get different hashes.

**These two functions work only in native programs and servers.** Cloudflare's Web Crypto has no Argon2id. In a Worker they fail with a reason, so a weaker hash never takes its place without you knowing.

Do not use `sha256` for passwords. It is fast, so guessing is fast too.

## Check who sent a message

A service can sign each message with a secret you both know. The signature is called an HMAC. Work it out again and compare.

```text
import { verifyHmacSha256 } from "blasto:crypto";

function trusted(message: string, code: string): boolean {
    const answer = verifyHmacSha256(message, code, { keyEnv: "ORDER_SECRET" }) ?? "false";
    return answer === "true";
}
```

Use `verifyHmacSha256` instead of comparing two codes with `===`. It takes the same time wherever the codes differ, so the timing gives no hints. The code can be 64 hex digits, or 44 characters of base64 as Shopify and WooCommerce send it. If a service adds a label such as `sha256=`, remove it first.

Some services, such as Twilio, still sign with HMAC-SHA1. Use `verifyHmacSha1` for those. Its code is 40 hex digits or 28 characters of base64. Choose `hmacSha256` when you decide.

## Check a sign-in token

When someone signs in with Google, Microsoft or Apple, your program receives a token. It says who the person is, and the service signs it. `verifyJwt` checks that signature and returns the details inside, called claims.

```text
import { verifyJwt } from "blasto:crypto";

function visitor(token: string, keys: string): string {
    if (const claims = verifyJwt(token, keys, "https://accounts.google.com", "my-cafe-app")) {
        return claims;
    } else (const reason) {
        return reason;
    }
}
```

Give it four things.

1. The token.
2. The service's public keys. Services publish them as JSON at a web address, often called a JWKS. Read it with [`blasto:http`](http.md) and keep a copy for an hour or so.
3. The issuer, which is the service that you expect. Copy it from the service's guide.
4. The audience, which is the ID that the service gave your app.

The last two matter. A real token made for another app also has a good signature. `verifyJwt` refuses it, along with a token that has expired, has no end time or was changed. It allows clocks to differ by one minute.

If the reason is `no key in the list matches the token`, the service may have changed its keys. Read the list again once.

`verifyJwt` does not check a `nonce`. If you sent one when the person signed in, compare it with the `nonce` in the claims.

## Check a signature

**Source preview.** Some services sign what they send you with a private key and publish the matching public key. Discord does this for its messages, and license files often work this way. `verifyEd25519` tells you if the text is real.

```text
import { verifyEd25519 } from "blasto:crypto";

function real(order: string, signature: string, publicKey: string): boolean {
    return (verifyEd25519(order, signature, publicKey) ?? "false") === "true";
}
```

Change one letter of the order and the answer is `false`. The signature and the key can be hex or base64. Check the text exactly as it arrived, before you read or change it.

A signature does not say when it was made. Look for a time in the text and refuse old ones.

## Sign a token

Some services, such as Sign in with Apple and Google Cloud, ask your program to sign a token of its own.

```text
signJwt("{\"iss\":\"my-team\",\"exp\":1900000000}", "key-1", { keyEnv: "SIGNING_KEY" })
```

The first input is your claims as JSON. They need an `exp`, which is the end time in seconds since 1970. The second is the key ID that the service gave you. Use `""` if you have none.

Save the private key file in the variable, from `-----BEGIN PRIVATE KEY-----` to the end. You can write `\n` for each line break. The key chooses the method: RSA gives RS256, P-256 gives ES256 and Ed25519 gives EdDSA. An RSA key needs at least 2,048 bits.

## Make a value nobody can guess

```text
import { randomBytes, randomUuid } from "blasto:crypto";

function main(): void {
    console.log(randomBytes(16));
    console.log(randomUuid());
}
```

`randomBytes(16)` returns 16 random bytes as 32 hex digits. That suits a one-time link. `randomUuid()` returns an ID such as `3b241101-e2bb-4255-8caf-4136c566a962`. Both use your computer's secure random source, so you see new values each time.

## Write text in another alphabet

Some services accept only plain letters and digits. `base64Encode("Tea")` returns `VGVh` and `hexEncode("Tea")` returns `546561`. The matching decode functions turn them back. **This does not hide anything.** Anyone can decode it. Use `encrypt` for private text.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const note = decrypt(saved, { keyEnv: "NOTE_KEY" })) {
    console.log(note);
} else (const reason) {
    console.log(reason);
}
```

Every call can fail, even `sha256`. `blasto test` builds without extra packages, so there each call that passes the first checks fails with `crypto calls are off in tests`. Use this to test your backup.

## Use it in a Cloudflare Worker

The same calls use Web Crypto, which is built into Cloudflare. Every function works there except `hashPassword` and `verifyPassword`. A Worker and a native program with the same key can open each other's notes and check each other's codes.

Save the key as a secret, using the name from your code.

```sh
npx wrangler secret put NOTE_KEY
```

One visit can make up to 20 calls, and each crypto function counts as one. See [how a Worker makes calls](http.md#use-it-in-a-cloudflare-worker).

Your route is public. Do not return a decrypted note to every visitor.

## Function reference

| Function | Result |
| --- | --- |
| `sha256Bytes(data)` | A fingerprint of up to 1 MiB of raw bytes, as 64 lowercase hex digits. |
| `sha256(text)` | A fingerprint of the text, as 64 lowercase hex digits. |
| `sha512(text)` | A longer fingerprint, as 128 lowercase hex digits. |
| `hmacSha256(text, { keyEnv })` | A code that only someone with the key can make, as 64 lowercase hex digits. |
| `verifyHmacSha256(text, code, { keyEnv })` | `true` if the code matches and `false` if not. |
| `hmacSha1(text, { keyEnv })` | A code for services that still use SHA-1, as 40 lowercase hex digits. |
| `verifyHmacSha1(text, code, { keyEnv })` | `true` if the code matches and `false` if not. |
| `verifyEd25519(text, signature, publicKey)` | `true` if the signature matches and `false` if not. **Source preview.** |
| `signJwt(claimsJson, keyId, { keyEnv })` | A signed token. |
| `verifyJwt(token, keysJson, issuer, audience)` | The claims in the token as JSON. It fails if any check fails. |
| `encrypt(plaintext, { keyEnv })` | The locked text in base64. |
| `decrypt(encrypted, { keyEnv })` | The original text. |
| `hashPassword(password)` | An Argon2id hash to save. Native programs and servers only. |
| `verifyPassword(password, hash)` | `true` if the password matches and `false` if not. Native programs and servers only. |
| `randomBytes(count)` | Random bytes as lowercase hex, two digits for each byte. |
| `randomUuid()` | A random ID, version 4. |
| `base64Encode(text)` and `base64Decode(encoded)` | Text to base64 and back. |
| `base64UrlEncode(text)` and `base64UrlDecode(encoded)` | Text to web-safe base64 and back. **Source preview.** |
| `hexEncode(text)` and `hexDecode(encoded)` | Text to lowercase hex and back. |

`count` is a `u32`. Every other input is a string. Every function returns a `string`.

## Limits

- Text can hold up to 1 MiB. Encoded or encrypted text can hold up to 2 MiB.
- A password can hold 1 to 1024 bytes. `randomBytes` makes 1 to 1024 bytes.
- A token can hold up to 64 KiB. `verifyJwt` accepts RS256, ES256 and EdDSA with Ed25519. It refuses tokens signed with a shared secret or not signed at all.
- `decrypt`, `base64Decode`, `base64UrlDecode` and `hexDecode` return text. They fail if the bytes are not UTF-8 text.
- `base64Encode` and `base64Decode` use the standard alphabet with `+`, `/` and `=` at the end. `base64UrlEncode` and `base64UrlDecode` use `-` and `_` without `=`, so the result fits in a link or a file name. Each decoder accepts only its own kind.
- `encrypt` uses AES-256-GCM. The result is base64 of a new random 12-byte nonce, then the encrypted text, then a 16-byte tag. Change the key before you lock 4 billion texts with it.
- To change a key, open each text with the old one and lock it with the new one. Keep the old key until you finish.

| Reason | What to check |
| --- | --- |
| `missing environment variable NAME` | The variable is set where the program runs. |
| `environment variable NAME must hold a 32-byte key in base64 or hex` | Make the key with one of the `openssl` commands above. |
| `the encrypted text was changed or the key is different` | You have the whole text and the key that locked it. |
| `use a code of 64 hex digits or 44 base64 characters` | The code has no label or spaces. |
| `use a signature of 64 bytes, as hex or base64` | The signature is complete and has no label or spaces. |
| `use an Ed25519 public key, as hex or base64` | The key is 32 bytes, or 44 bytes with the usual wrapper around it. |
| `no key in the list matches the token` | Read the service's key list again. |
| `the token came from a different issuer` or `the token is for a different audience` | The issuer and audience match the service's guide exactly. |
| `environment variable NAME must hold a PKCS#8 private key in PEM` | The key starts with `-----BEGIN PRIVATE KEY-----`. Change an older file with `openssl pkcs8 -topk8 -nocrypt -in old.pem`. |
| `use a password hash made by hashPassword` | The saved hash is complete and starts with `$argon2id$`. |
| `the password hash needs too much memory or time to check` | Another program made the hash with very high settings. |
| `the text is not valid base64` or `the text is not valid hex` | The text is complete and has no spaces. |

Reasons never include a key, a password or your text. Browser, CGI, assembly and non-desktop `--target` builds do not support these calls. See [where modules work](stdlib.md#where-modules-work).
