# IMAP

**Source preview.** Your café keeps its mail on its own server. A small program can find the messages about tea, save a draft and move old mail away.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs and servers. A Worker cannot open this connection.

## Find messages

Save this program as `mail.blasto`.

```text
import { listMessages } from "blasto:imap";

function main(): void {
    if (const found = listMessages("tea")) {
        console.log(found);
    } else (const reason) {
        console.log(`No mail read: ${reason}`);
    }
}
```

Your email company lists its mail server, often under "IMAP settings". Put the address, user name and password in variables. Blasto never accepts a password in a `.blasto` file.

```sh
target/release/blasto build mail.blasto -o mail
export IMAP_URL='imaps://mail.example.com'
export IMAP_USER='orders@cafe.test'
export IMAP_PASSWORD='your-password'
./mail
```

If messages 1 and 4 mention tea, the answer has the line `* SEARCH 1 4`. Pass one of those numbers to `getMessage` to read it. No AI is involved.

## The address of the mail server

| `IMAP_URL` | Connection |
| --- | --- |
| `mail.example.com` or `imaps://mail.example.com` | Encrypted from the start, on port 993. |
| `imap://mail.example.com` | Starts on port 143, then switches to an encrypted connection with STARTTLS. |
| `imap://127.0.0.1:1143` | A practice server on your own computer. It can skip encryption. |

Blasto checks the server's certificate before it sends the password. If a server away from your computer offers no encryption, the call fails and nothing is sent. Only `127.0.0.1`, `::1` and `localhost` count as your own computer. If your company signs its own certificates, put the path to its certificate file in `SSL_CERT_FILE`.

## Save a draft

Pass JSON with `to`, `subject` and `body`. The draft becomes a normal email that any mail app can open.

```text
createDraft("{\"to\":\"sam@cafe.test\",\"subject\":\"Hi\",\"body\":\"Your tea is ready.\"}")
```

| Name | Use |
| --- | --- |
| `to` | One address or a list, such as `"sam@cafe.test"` or `"Sam <sam@cafe.test>"`. Required. |
| `subject` | One line of text. Required. |
| `body` | The message as plain text. Required. |
| `html` | The same message with formatting. |
| `from` | The sender. Leave it out to use the user name, if that is an address. |
| `cc` and `bcc` | More people. The saved copy shows both. |
| `replyTo` | Where an answer goes, if not to `from`. |
| `inReplyTo` | The ID of the message you answer, so mail apps group the two. |
| `attachments` | A list of files, each with `filename`, `mimeType` and `contentBase64`. |

Put text from a visitor through `JSON.stringify`. A line break in a name, address or subject is refused, so a visitor cannot add people of their own.

IMAP does not deliver mail. `send` and `sendDraft` only put a copy in the Sent folder. Use [`blasto:smtp`](smtp.md) to deliver the message.

## Function reference

| Function | Result |
| --- | --- |
| `listMessages(query)` | The server's list of messages that contain the text. An empty search lists all. |
| `listThreads(query)` | The same as `listMessages`. It does not group messages yet. |
| `getMessage(id)` | The whole message as the server wrote it. |
| `getAttachment(id, attachmentId)` | The whole message, including every attachment. It does not pick one out yet. |
| `listDrafts()` | The server's list of messages in Drafts. |
| `createDraft(json)` | `OK` when the draft is saved. |
| `updateDraft(id, json)` | `OK` when the new draft is saved and the old one is deleted. |
| `deleteDraft(id)` | `OK` when the draft is deleted. |
| `send(json)` | `OK` when a copy is in Sent. |
| `sendDraft(id)` | `OK` when the draft has moved to Sent. |
| `listLabels()` | The server's list of folders. |
| `createLabel(name)` | `OK` when the folder exists. |
| `deleteLabel(name)` | `OK` when the folder is deleted. |
| `addLabel(id, name)` | `OK` when the message has moved from the inbox to the folder. |
| `removeLabel(id, name)` | `OK` when the message has moved from the inbox to Trash. |
| `markRead(id)` and `markUnread(id)` | `OK` when the message is marked. |
| `archive(id)` and `trash(id)` | `OK` when the message has moved to Archive or Trash. |
| `deleteMessage(id)` | `OK` when the message is deleted from the inbox. |

Every function accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `urlEnv` | `"IMAP_URL"` | The variable with the mail server address. |
| `userEnv` | `"IMAP_USER"` | The variable with the user name. |
| `tokenEnv` | `"IMAP_PASSWORD"` | The variable with the password. |

## Limits

- An ID is the position of a message, such as `12`. Positions can change when another program deletes mail, so list the messages again before you delete or move one.
- A folder name can hold quotes and spaces. For a name in another alphabet, use the form that `listLabels` shows.
- The folders must be named `Drafts`, `Sent`, `Archive` and `Trash`.
- An email or a reply can hold up to 1 MiB. Text and files take about a third more room in an email, so keep them under 750 KB together.
- A call stops after 30 seconds, or after 4 seconds in a native server. The server may still finish a change that it already received.
- `blasto test` never opens a connection. Every call fails with `the network is off in tests`.

| Reason | What to check |
| --- | --- |
| `could not connect to the mail server` | The address and port. |
| `could not make a safe connection to the mail server` | The server's certificate. |
| `the mail server does not offer a safe connection, so nothing was sent` | Use an `imaps://` address, or ask your email company for one. |
| `the mail server refused the user name or password` | Both values. Some companies need a separate app password. |
| `the mail server has no message with that ID` | List the messages again. Nothing was changed. |
| `the mail server refused the request` | The message ID and folder name. |

Reasons never include an address, a password, a message or the server's own words.
