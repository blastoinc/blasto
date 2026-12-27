# Email a customer when their drink is ready

A small Blasto program tells a customer that their drink is ready. It runs in a Cloudflare Worker on your computer. A pretend mailbox prints the email, so nothing is really sent. You don't need a Cloudflare or email account, and no AI is involved.

**Source preview.** This needs a compiler built from this checkout. It is not in a published release yet.

## Build it

From the project folder, use Rust 1.88+ with Cargo and rustup, a native linker and Node.js 22.19+.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
cd examples/worker-mail
mkdir build
../../target/release/blasto build ready.blasto --emit=worker-module --release -o build/ready
```

## Try it

Start the pretend mailbox in one terminal.

```sh
node mailbox.mjs
```

Start the Worker in a second terminal, from the same folder.

```sh
npx --yes wrangler@4.176.0 dev --local
```

Say that a mint tea is ready from a third terminal.

```sh
curl -d 'Mint tea' http://127.0.0.1:8844/ready
```

You see `Email sent`, and the mailbox prints the message for `sam@cafe.test`. Stop the mailbox with Ctrl+C and try again. Now you see `No email sent: could not connect to the mail server`.

## Use a real account

[ready.blasto](ready.blasto) stays the same. Put your mail company's address in `SMTP_URL`, such as `smtps://mail.example.com`, and your own sender in `from`. Save the password with `wrangler secret put SMTP_PASSWORD`. Blasto then uses an encrypted connection and checks who it is talking to.

The Worker chooses the customer, not the visitor. Anyone who can open the page can still send that email again, so add a sign-in check before you put it online. See the [email guide](../../docs/language/smtp.md).
