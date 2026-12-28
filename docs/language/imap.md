# IMAP

**Source preview.** Your café keeps its mail on its own server. A small program can find the messages about tea, save a draft and move old mail away.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

The same program runs on your computer and in a [Cloudflare Worker](#use-it-in-a-cloudflare-worker).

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

## Save the files in a message

`listAttachments` names each file. `getAttachment` returns one of them as [base64](https://developer.mozilla.org/en-US/docs/Glossary/Base64), a way to write any file as text.

```text
listAttachments("4")
getAttachment("4", "2")
```

A message with a menu could give `[{"id":"2","filename":"menu.pdf","mimeType":"application/pdf"}]`. The second line then returns the menu. Reading a file this way leaves the message unread.

## Work in another folder

Calls that read or change a message use the inbox. Pick another folder with `folder`.

```text
listMessages("tea", { folder: "Orders", uid: true })
trash("1042", { folder: "Orders", uid: true })
```

Without `uid`, an ID is a position, such as the fourth message. It changes when another program deletes mail. With `uid: true`, an ID belongs to one message for good, as long as the folder stays the same. Use the option in both calls, because the two kinds of number differ.

## Wait for new mail

A customer writes, and your program should know right away. `waitForMail` waits until a message comes in and returns its ID.

```text
const id = waitForMail("");
console.log(getMessage(id, { uid: true }));
```

This prints the next message that arrives. The mail server speaks up by itself, so the program does not have to keep asking.

To read more than one, pass the last ID to the next call. A message that came in between is not lost, because the call returns it at once.

```text
let last = waitForMail("", { timeoutMs: 600000 });
for (let i = 0; i < 10; i += 1) {
    console.log(getMessage(last, { uid: true }));
    last = waitForMail(last, { timeoutMs: 600000 });
}
```

A call waits up to 30 seconds, or as long as `timeoutMs` says. Then it fails with `no new mail came in time`. Waiting does not mark a message as read.

## Send any other command

A mail server knows more commands than this page lists. `command` sends one and returns the whole reply. Write `?` where a value goes, and pass the values as a JSON list.

```text
command("SEARCH UNSEEN FROM ? SINCE 1-Jan-2026", "[\"sam@cafe.test\"]")
command("STATUS ? (MESSAGES UNSEEN)", ["Orders"])
```

The first line finds unread messages from Sam. The second counts the messages in a folder. Blasto sends each value as one piece of text, so a visitor cannot add a command. Never join a visitor's text into the command itself.

A command that works on messages opens the inbox first, or the `folder` you name. For lasting IDs, write them into the command, such as `UID SEARCH ALL`. Blasto signs in and closes the connection itself, so it refuses commands such as `LOGIN`, `LOGOUT` and `IDLE`. For `IDLE`, use `waitForMail`. The [IMAP standard](https://www.rfc-editor.org/rfc/rfc9051#section-6) lists the rest.

## Sign in with an access token

Gmail and Microsoft can give a program an access token instead of a password. Put it in a variable and name that variable.

```text
listMessages("tea", { accessTokenEnv: "MAIL_TOKEN" })
```

A token stops working after a while, often an hour. Blasto does not renew a token in a variable. To read the mail of people who sign in themselves, use a [connected account](oauth.md#read-and-send-mail), which Blasto can renew.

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

## Use it in a Cloudflare Worker

Save the three variables in your Worker, with `wrangler secret put IMAP_PASSWORD` for the password. A Worker that [runs your own program](worker.md#let-your-own-program-make-calls) must also pass them in `env`.

A Worker trusts only certificates from a public authority. `SSL_CERT_FILE` has no effect there.

## Function reference

| Function | Result |
| --- | --- |
| `listMessages(query)` | The server's list of messages that contain the text. An empty search lists all. |
| `listThreads(query)` | The same messages in groups, such as `* THREAD (1 4)(2)`. If the server cannot group them, the answer is the plain list. |
| `getMessage(id)` | The whole message as the server wrote it. |
| `listAttachments(id)` | JSON with the `id`, `filename` and `mimeType` of each file. |
| `getAttachment(id, attachmentId)` | One file as base64. |
| `listDrafts()` | The server's list of messages in Drafts. |
| `createDraft(json)` | `OK` when the draft is saved. |
| `updateDraft(id, json)` | `OK` when the new draft is saved and the old one is deleted. |
| `deleteDraft(id)` | `OK` when the draft is deleted. |
| `send(json)` | `OK` when a copy is in Sent. |
| `sendDraft(id)` | `OK` when the draft has moved to Sent. |
| `listLabels()` | The server's list of folders. |
| `createLabel(name)` | `OK` when the folder exists. |
| `renameLabel(name, newName)` | `OK` when the folder has its new name. |
| `deleteLabel(name)` | `OK` when the folder is deleted. |
| `addLabel(id, name)` | `OK` when the message has moved to the folder. |
| `removeLabel(id, name)` | `OK` when the message has moved to Trash. The name only has to be a valid folder name. |
| `copyMessage(id, name)` | `OK` when the folder has a copy. |
| `markRead(id)` and `markUnread(id)` | `OK` when the message is marked. |
| `addFlag(id, flag)` and `removeFlag(id, flag)` | `OK` when the mark is changed. Use a word of your own, such as `$Paid`, or a standard mark, such as `\\Flagged` for a star. |
| `archive(id)` and `trash(id)` | `OK` when the message has moved to Archive or Trash. |
| `deleteMessage(id)` | `OK` when the message is deleted for good. |
| `waitForMail(after)` | The lasting ID of the first message after this one. Use `""` for the next message that comes in, or `"0"` for the first one in the folder. |
| `command(command, values)` | The server's whole reply. Leave out `values` if the command has no `?`. |

Every function accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `urlEnv` | `"IMAP_URL"` | The variable with the mail server address. |
| `userEnv` | `"IMAP_USER"` | The variable with the user name. |
| `tokenEnv` | `"IMAP_PASSWORD"` | The variable with the password. |
| `accessTokenEnv` | none | The variable with an access token, to use instead of a password. |
| `user` | none | The user name for this call, in place of `userEnv`. |
| `account` | none | Someone's [connected account](oauth.md#read-and-send-mail), in place of a password. |
| `folder` | the inbox | The folder with the message. Draft calls always use Drafts. |
| `uid` | `false` | Use IDs that stay with one message. |
| `timeoutMs` | `30000` | How long `waitForMail` waits in all, from 1 to 600000 milliseconds. |

## Limits

- Without `uid: true`, list the messages again before you delete or move one, because positions change.
- An older server has no command to delete or move one message. Blasto then also clears messages in that folder that another mail app already marked as deleted.
- A folder name can hold quotes and spaces. For a name in another alphabet, use the form that `listLabels` shows.
- Many servers say which folder holds drafts, sent mail, old mail and trash, whatever its name. If yours does not, the folders must be named `Drafts`, `Sent`, `Archive` and `Trash`.
- An email or a reply can hold up to 1 MiB. Text and files take about a third more room in an email, so keep them under 750 KB together.
- A server that cannot speak up by itself is asked again every second.
- `waitForMail` signs in for each call. In a native server it waits at most 4 seconds.
- Any other call stops after 30 seconds, or after 4 seconds in a native server. The server may still finish a change that it already received.
- `blasto test` never opens a connection. Every call fails with `the network is off in tests`.

| Reason | What to check |
| --- | --- |
| `could not connect to the mail server` | The address and port. In a Worker, this can also mean that the certificate is not trusted. |
| `could not make a safe connection to the mail server` | The server's certificate. |
| `the mail server does not offer a safe connection, so nothing was sent` | Use an `imaps://` address, or ask your email company for one. |
| `the mail server refused the user name or password` | Both values. Some companies need a separate app password. |
| `the mail server refused the user name or access token` | Both values, and whether the token is still valid. |
| `the mail server does not accept an access token` | Use a password instead. |
| `no new mail came in time` | Call `waitForMail` again with the same ID, or set a longer `timeoutMs`. |
| `the mail server has no message with that ID` | List the messages again. Nothing was changed. |
| `the message has no attachment with that ID. Use listAttachments to see them` | The second input of `getAttachment`. |
| `the mail server refused the request` | The message ID and folder name. |

Reasons never include an address, a password, a message or the server's own words.
