# Greet a visitor from a checked sample identity

The first visitor sees **Welcome, Maya!** The second sample has expired,
so the host uses a plain **Hello!** Both see a greeting. Nothing here
grants access, opens a session or changes an account.

This offline exercise shows one part of an OpenID Connect (OIDC) client.
The [Python host](demo.py) checks a fictional ID token and sends just
`{"givenName":"Maya"}` to [Blasto](welcome.blasto). The compiler and
greeting program never receive a token or key. No browser, network
connection, external provider, account, cookie or AI service is involved.

## Run the two examples

Use the source preview after 0.8.0, Rust with Cargo and Python 3.11+
with PyJWT and cryptography already available. Tested with Python 3.12,
PyJWT 2.13.0 and cryptography 50.0.0. From the repository root, use a
local compiler build. If needed, build it first with
`cargo build --release --locked --offline` using cached dependencies.

```sh
python3 -I examples/oidc-local/demo.py target/release/blasto
```

The script builds a temporary greeting program and prints these lines.

```text
Welcome, Maya!
Hello!
```

## What travels between the programs

1. Each built-in case creates a temporary signing key in memory with
   cryptography. PyJWT signs invented claims. The sample host knows the
   expected public key separately from the reply.
2. The host checks which sample request the reply belongs to. PyJWT
   checks the signature, issuer, audience and registered time claims.
   The host checks the visit label (nonce) and a short printable first
   name. No result is logged during these checks.
3. For a checked name, the host passes a one-field JSON record on standard
   input. Blasto returns plain text. If the check fails, the host skips
   that call and uses the plain greeting.

The fixed request and visit labels are test fixtures. This sample takes
no real callbacks or tokens. It has no provider discovery, browser
redirects, authorization code exchange, access tokens or key management.
PyJWT handles JWT verification only. Use a full OIDC client for live
sign-in. OAuth access tokens describe delegated access. Here the display
name comes from a checked ID token.

The [OAuth module](../../docs/language/oauth.md) covers connected service
accounts. The separate [session example](../sessions/README.md) starts
with a host session. This exercise uses neither.

## Check the handoff

```sh
target/release/blasto check examples/oidc-local/welcome.blasto
target/release/blasto test examples/oidc-local/welcome.blasto
python3 -B examples/oidc-local/test.py target/release/blasto
```

The [tests](test.py) run the compiled greeting with two names, including
one with an accent. They check the exact data passed to the process and
the absence of diagnostic output. They also exercise an unrelated request,
a different sample signing key, mismatched claims, missing fields, an
expired sample and invalid display text. The Python tests reject network
lookups and connection attempts.
