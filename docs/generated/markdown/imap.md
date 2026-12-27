# blasto:imap

Read a mailbox on an IMAP server, save a draft and move messages.

Example: `listMessages("tea")`

Native: yes. Workers: no. WASI: no. Browser: no.

## listMessages

`listMessages(query: string): string`

List messages that match a search.

Example: `listMessages("tea")`

## listThreads

`listThreads(query: string): string`

List messages that match a search, like listMessages.

Example: `listThreads("tea")`

## getMessage

`getMessage(id: string): string`

Read one message, including its text.

Example: `getMessage("12")`

## getAttachment

`getAttachment(id: string, attachmentId: string): string`

Read the whole message that holds an attachment.

Example: `getAttachment("12", "2")`

## listDrafts

`listDrafts(): string`

List saved drafts.

Example: `listDrafts()`

## createDraft

`createDraft(json: string): string`

Save a draft from JSON with to, subject and body.

Example: `createDraft("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")`

## updateDraft

`updateDraft(id: string, json: string): string`

Replace a saved draft.

Example: `updateDraft("3", "{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")`

## deleteDraft

`deleteDraft(id: string): string`

Delete a saved draft.

Example: `deleteDraft("3")`

## send

`send(json: string): string`

Save a message in Sent. Use blasto:smtp to deliver it.

Example: `send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")`

## sendDraft

`sendDraft(id: string): string`

Move a draft to Sent. Use blasto:smtp to deliver it.

Example: `sendDraft("3")`

## listLabels

`listLabels(): string`

List folders.

Example: `listLabels()`

## createLabel

`createLabel(name: string): string`

Create a folder.

Example: `createLabel("Orders")`

## deleteLabel

`deleteLabel(id: string): string`

Delete a folder.

Example: `deleteLabel("Orders")`

## addLabel

`addLabel(id: string, labelId: string): string`

Move a message to a folder.

Example: `addLabel("12", "Orders")`

## removeLabel

`removeLabel(id: string, labelId: string): string`

Move a message from the inbox to Trash.

Example: `removeLabel("12", "Orders")`

## markRead

`markRead(id: string): string`

Mark a message as read.

Example: `markRead("12")`

## markUnread

`markUnread(id: string): string`

Mark a message as unread.

Example: `markUnread("12")`

## archive

`archive(id: string): string`

Archive a message.

Example: `archive("12")`

## trash

`trash(id: string): string`

Move a message to trash.

Example: `trash("12")`

## deleteMessage

`deleteMessage(id: string): string`

Delete a message.

Example: `deleteMessage("12")`
