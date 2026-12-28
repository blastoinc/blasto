# Send email

**Source preview.** A drink is ready, so your café emails the customer. A small program can send that email through the mail account you already have. The same program runs on your computer and in a Cloudflare Worker.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Send one email

Save this program as `ready.blasto`.

```text
import { send } from "blasto:smtp";

function main(to: string, drink: string): void {
    const mail = `{
        "from": "Corner Café <orders@cafe.test>",
        "to": ${JSON.stringify(to)},
        "subject": ${JSON.stringify(`Your ${drink} is ready`)},
        "body": "Come and pick it up at the counter."
    }`;
    if (const done = send(mail)) {
        console.log("Email sent");
    } else (const reason) {
        console.log(`No email sent: ${reason}`);
    }
}
```

Your email company lists its mail server, often under "SMTP settings". Put the address, user name and password in variables. Blasto never accepts a password in a `.blasto` file.

```sh
target/release/blasto build ready.blasto -o ready
export SMTP_URL='smtps://mail.example.com'
export SMTP_USER='orders@cafe.test'
export SMTP_PASSWORD='your-password'
./ready sam@cafe.test 'Mint tea'
```

It prints `Email sent`. That means the mail server accepted the message. It can still end up in a spam folder or bounce later. No AI is involved.

To practice without a real account, use the [mail example](https://github.com/blastoinc/blasto/tree/main/examples/worker-mail). Its pretend mailbox prints each email and sends nothing.

## What a message can hold

| Name | Use |
| --- | --- |
| `to` | One address or a list, such as `"sam@cafe.test"` or `"Sam <sam@cafe.test>"`. Required. |
| `subject` | One line of text. Required. |
| `body` | The message as plain text. Required. |
| `html` | The same message with formatting. Mail apps that cannot show it use `body`. |
| `from` | The sender. Leave it out to use the user name, if that is an address. |
| `cc` | More people. Everyone can see them. |
| `bcc` | More people. Nobody else can see them. |
| `replyTo` | Where an answer goes, if not to `from`. |
| `inReplyTo` | The ID of the message you answer, so mail apps group the two. |
| `attachments` | A list of files, each with `filename`, `mimeType` and `contentBase64`. |

Put text from a visitor through `JSON.stringify`, as the program above does. A line break in a name, address or subject is refused, so a visitor cannot add people of their own. Write `html` with the [template syntax](syntax.md#html-templates), which makes a visitor's text safe to show.

## The address of the mail server

| `SMTP_URL` | Connection |
| --- | --- |
| `smtps://mail.example.com` | Encrypted from the start, on port 465. |
| `smtp://mail.example.com` | Starts on port 587, then switches to an encrypted connection. |
| `smtp://127.0.0.1:2525` | A practice server on your own computer. It can skip encryption. |

Blasto checks the server's certificate before it sends the password. If a server away from your computer offers no encryption, the call fails and nothing is sent. Only [`relay`](#use-a-mail-server-on-your-own-network) allows that.

## Sign in with an access token

Gmail and Microsoft can give a program an access token instead of a password. Put it in a variable and name that variable.

```text
send(mail, { accessTokenEnv: "MAIL_TOKEN" })
```

A token stops working after a while, often an hour. Blasto does not renew a token in a variable. To send mail for people who sign in themselves, use a [connected account](oauth.md#read-and-send-mail).

## Use a mail server on your own network

Some offices have a mail server that takes mail from every computer in the building. It has no user name or password. Add `relay: true` for a server like that. The message must name its sender in `from`.

```text
send(mail, { relay: true })
```

Only `SMTP_URL` is needed, such as `smtp://mail.office.lan:25`. With `smtp://`, anyone on that network can read the message, so use this only on a network you trust. If the server can switch to encryption, add `startTls: true`. Blasto then checks the certificate, and sends nothing if the switch fails. With `smtps://`, the connection is encrypted and Blasto checks the certificate.

## Use it in a Cloudflare Worker

Save the three variables in your Worker, with `wrangler secret put SMTP_PASSWORD` for the password. A Worker that [runs your own program](worker.md#let-your-own-program-make-calls) must also pass them in `env`.

- Use port 465 or 587. Cloudflare blocks port 25.
- Cloudflare blocks these connections to its own addresses, so pick another company's mail server.
- You can also send with a web service such as [`blasto:resend` or `blasto:sendgrid`](services.md).

On your own Node.js server, call [`useConnect`](worker.md#run-it-on-your-own-server) once. Port 25 works there too.

## Function reference

| Function | Result |
| --- | --- |
| `send(json)` | `OK` when the mail server accepts the message. |
| `reply(json)` | The same. The JSON must also have `inReplyTo`. |
| `forward(json)` | The same as `send`. Put the old message in `body` or `attachments`. |

| Option | Default | Use |
| --- | --- | --- |
| `urlEnv` | `"SMTP_URL"` | The variable with the mail server address. |
| `userEnv` | `"SMTP_USER"` | The variable with the user name. |
| `tokenEnv` | `"SMTP_PASSWORD"` | The variable with the password. |
| `accessTokenEnv` | none | The variable with an access token, to use instead of a password. |
| `user` | none | The user name for this call, in place of `userEnv`. |
| `relay` | `false` | Send without signing in, through a server on your own network. |
| `startTls` | `false` | With `relay` and `smtp://`, send nothing until the connection is encrypted. |
| `account` | none | Someone's [connected account](oauth.md#read-and-send-mail), in place of a password. |

## Limits

- The JSON can hold up to 1 MiB, including attachments. One message can go to 100 addresses.
- If the server refuses one address, nobody gets the message.
- A call stops after 30 seconds, or after 4 seconds in a native server. Blasto never sends a message twice by itself.
- `blasto test` never opens a connection. Every call fails with `the network is off in tests`.
- To read an inbox, use [`blasto:imap`](imap.md).

| Reason | What to check |
| --- | --- |
| `could not connect to the mail server` | The address and port. In a Worker, this can also mean that the certificate is not trusted. |
| `could not make a safe connection to the mail server` | The server's certificate. |
| `the mail server refused the user name or password` | Both values. Some companies need a separate app password. |
| `the mail server refused the user name or access token` | Both values, and whether the token is still valid. |
| `the mail server does not accept an access token` | Use a password instead. |
| `the mail server refused a recipient with code 550` | Every address in `to`, `cc` and `bcc`. |
| `the mail server did not confirm the message. It may still have been sent` | Look for the message before you send it again. |

Reasons never include an address, a password, your message or the server's own words.
