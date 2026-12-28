# Gmail

**Source preview.** Read the café inbox, save a draft and send a reply from Gmail.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers.

## Try a call

Save this program as `mail.blasto`.

```text
import { listMessages } from "blasto:gmail";

function main(): void {
    console.log(listMessages("tea"));
}
```

You need a token in an environment variable. Blasto never accepts a token in a `.blasto` file.

```sh
target/release/blasto build mail.blasto -o mail
export GMAIL_ACCESS_TOKEN='your-token'
./mail
```

No AI is involved.

To send or save a draft, pass JSON with these fields.

| Field | What it holds |
| --- | --- |
| `to` | One address, or a list. Write `sam@cafe.test` or `Sam <sam@cafe.test>`. |
| `subject` | The subject, on one line. |
| `body` | The message as plain text. |
| `html` | The same message as a web page. Mail apps show it instead of `body`. |
| `cc` and `bcc` | More people. Nobody sees who is in `bcc`. |
| `from` and `replyTo` | One address each. Leave `from` out to use your own. |
| `inReplyTo` | The `Message-ID` header of the message that you answer. |
| `attachments` | A list of files, each with `filename`, `mimeType` and `contentBase64`. |

`to`, `subject` and `body` are required. A misspelled field or a broken address stops the call before anything is sent. The JSON can hold up to 1 MiB.

To keep a reply in the same thread, start its subject with the old one, as in `Re: Tea`.

## Point at a test server

Set `urlEnv` to the name of a variable that holds the base address. Tests can use `http://127.0.0.1` with a port. A live service must use `https`.

```text
listMessages("tea", { urlEnv: "GMAIL_API_URL", tokenEnv: "GMAIL_ACCESS_TOKEN" })
```

## Reach the rest of Gmail

`request` sends any method, path and body to Gmail with the same token. Read the path in the service's own guide.

```text
request("GET", "/gmail/v1/users/me/profile", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | What it does |
| --- | --- |
| `listMessages` | List messages that match a search. |
| `listThreads` | List threads that match a search. |
| `getMessage` | Read one message, including its text. |
| `getAttachment` | Read one attachment as JSON with its bytes. |
| `listDrafts` | List saved drafts. |
| `createDraft` | Save a draft from JSON with to, subject and body. |
| `updateDraft` | Replace a saved draft. |
| `deleteDraft` | Delete a saved draft. |
| `send` | Send a message. JSON can include a reply, a forward or attachments. |
| `sendDraft` | Send a saved draft. |
| `listLabels` | List labels or folders. |
| `createLabel` | Create a label or folder. |
| `deleteLabel` | Delete a label or folder. |
| `addLabel` | Add a label or folder to a message. |
| `removeLabel` | Remove a label or folder from a message. |
| `markRead` | Mark a message as read. |
| `markUnread` | Mark a message as unread. |
| `archive` | Archive a message. |
| `trash` | Move a message to trash. |
| `deleteMessage` | Delete a message. |
| `request` | Call any path of Gmail with your token and return the reply as text. |
| `requestBytes` | Call any path of Gmail with your token and return a file as base64. |
| `requestFull` | Call any path of Gmail with your token and return the status, the headers and the body as JSON. |

Every function returns the reply as text, or `OK` when the reply is empty. It accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"GMAIL_ACCESS_TOKEN"` | The variable with the access token or password. |
| `account` | None | Someone's [connected account](oauth.md), in place of `tokenEnv`. |
| `urlEnv` | `"GMAIL_API_URL"` | The variable with the base address. Default host: `GMAIL_API_URL`, or `https://gmail.googleapis.com` when that variable is empty. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a token here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a token, a password or a message body.
