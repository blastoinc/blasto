# Check attendance with a host session

A teacher assigned to class 7 sees **12 attendees**. The same teacher cannot read class 8. A signed-out visitor gets no count.

**Source preview after 0.8.0.** This example connects an existing server session to a [Blasto permission rule](class.blasto). The [Fetch handler](attendance.mjs) runs on the server. Only the teacher permission and class numbers enter Wasm. The check uses synthetic data and never opens a network port.

## Run the example

Use Node.js 22 or newer and Rust with the `wasm32-wasip1` target. From the root of the checkout, run the following commands.

```sh
cargo build --release --locked
node examples/sessions/check.mjs target/release/blasto
```

The script runs four Blasto tests, builds a private Node package in a temporary folder and calls the handler. Expect the final line to read `Class 7 has 12 attendees. Session, permission and isolation checks passed.`

## Connect an existing server

The host supplies the following values to `attendance`.

- `origin` is the exact HTTPS origin configured by the operator.
- `verifySession(request)` uses the host's existing authentication provider. Resolve a current, unrevoked session on each request. Return `null` for signed-out users. For a verified user return `{ teaches, assigned, expiresAt }` with a boolean, an assigned class number and an expiry in Unix milliseconds. Obtain the current assignment from trusted server data. Never copy these values from visitor headers or query parameters.
- `rules` is the server's loaded Blasto module. The [check](check.mjs) shows how to build and load it. Keep the package on the server.
- `readCount(id)` reads only the approved class. Use a trusted data source and enforce the same access scope when fetching real data.

The handler serves only `GET /classes/7/attendance` and the same path for other positive class numbers. Missing, revoked and expired sessions return 401. A different class or a missing permission returns 403. A failed host lookup returns 503. Responses disable caching.

The test uses a private in-memory map of requests to simulate the host. It provides no login endpoint, cookie issuer or identity provider. The host remains responsible for sign-in, secure session cookies, rotation, logout and revocation. This example covers read-only requests. Keep private data out of public generated routes.
