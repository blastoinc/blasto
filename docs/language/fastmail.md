# Fastmail

**Source preview.** Read the café inbox, save a draft and send a reply from Fastmail.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers.

## Try a call

Save this program as `mail.blasto`.

```text
import { listMessages } from "blasto:fastmail";

function main(): void {
    console.log(listMessages("tea"));
}
```

You need a token in an environment variable. Blasto never accepts a token in a `.blasto` file.

```sh
target/release/blasto build mail.blasto -o mail
export FASTMAIL_ACCESS_TOKEN='your-token'
./mail
```

No AI is involved.

## Send a message

```text
send("{\"to\":\"sam@cafe.test\",\"subject\":\"Hi\",\"body\":\"Your tea is ready.\"}")
```

This sends the message, keeps a copy in Sent and returns its ID, such as `{"id":"M1"}`. The token needs permission to send mail.

| Field | What it holds |
| --- | --- |
| `to` | One address, or a list. Write `sam@cafe.test` or `Sam <sam@cafe.test>`. |
| `subject` | The subject, on one line. |
| `body` | The message as plain text. |
| `html` | The same message as a web page. Mail apps show it instead of `body`. |
| `cc` and `bcc` | More people. Nobody sees who is in `bcc`. |
| `from` and `replyTo` | One address each. Leave `from` out to use the first address of the account. |
| `inReplyTo` | The `Message-ID` header of the message that you answer. |
| `attachments` | A list of files, each with `filename`, `mimeType` and `contentBase64`. |

`to`, `subject` and `body` are required. A misspelled field or a broken address stops the call before anything is sent. The JSON can hold up to 1 MiB.

If a send fails part of the way, the message stays in Drafts and the reason tells you to look there first. Check Sent too before you try again. When Fastmail sent the message but could not move it to Sent, the reason says not to send it again.

A saved draft never changes in Fastmail. `updateDraft` saves a new one, deletes the old one and returns the new ID.

## Point at a test server

Set `urlEnv` to the name of a variable that holds the base address. Tests can use `http://127.0.0.1` with a port. A live service must use `https`.

```text
listMessages("tea", { urlEnv: "FASTMAIL_API_URL", tokenEnv: "FASTMAIL_ACCESS_TOKEN" })
```

## Reach the rest of Fastmail

Fastmail does each job through a named method. `run` calls any of them with fields from JSON, and adds your account.

```text
run("Mailbox/get", "{\"ids\":null}")
```

The result is the answer of that method. Read the names in the [JMAP mail guide](https://www.rfc-editor.org/rfc/rfc8621.html). When a list of changes is refused in part, `run` still returns the whole answer, so look for `notCreated`, `notUpdated` and `notDestroyed` in it.

`request` sends any method, path and body to Fastmail's main address, and `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | Result |
| --- | --- |
| `listMessages(query)` | The 50 newest messages with this text, as a list. An empty search finds all. |
| `listThreads(query)` | The same, with one message from each conversation. |
| `getMessage(id)` | One message with its people, text and list of attachments. |
| `getAttachment(id, attachmentId)` | One file as `filename`, `mimeType` and `contentBase64`. Use the `blobId` from `getMessage`. |
| `listDrafts()` | The 50 newest drafts. |
| `createDraft(json)` | The ID of the new draft. |
| `updateDraft(id, json)` | The ID of the draft that replaces the old one. |
| `deleteDraft(id)` | `OK`. The draft is gone for good. |
| `send(json)` | The ID of the message. |
| `sendDraft(id)` | The ID of the message. |
| `listLabels()` | Every folder, with its ID, name and job. |
| `createLabel(name)` | The ID of the new folder. |
| `deleteLabel(id)` | `OK`. A folder that still has messages stays. |
| `addLabel(id, labelId)` | `OK`. The message is now in this folder too. |
| `removeLabel(id, labelId)` | `OK`. A message must stay in at least one folder. |
| `markRead(id)` and `markUnread(id)` | `OK`. |
| `archive(id)` | `OK`. The message moves from Inbox to Archive. |
| `trash(id)` | `OK`. The message is now only in Trash. |
| `deleteMessage(id)` | `OK`. The message is gone for good. |
| `run(method, json)` | The answer of any Fastmail method. |
| `request(method, path, body)` | The reply as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"FASTMAIL_ACCESS_TOKEN"` | The variable with the access token. |
| `urlEnv` | `"FASTMAIL_API_URL"` | The variable with the base address. Without it, Blasto uses `https://api.fastmail.com`. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a token here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

Each call first asks Fastmail for its addresses, then does the job, so it makes 2 to 5 requests. In a native program they share one time limit. In a Worker each request can have its own.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a token, a password or a message body.
