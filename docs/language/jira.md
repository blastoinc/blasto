# Jira

**Source preview.** Search issues and add a comment.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers.

## Try a call

Save this program as `jira.blasto`.

```text
import { searchIssues } from "blasto:jira";

function main(): void {
    console.log(searchIssues("project = CAFE"));
}
```

You need a token in an environment variable. Blasto never accepts a token in a `.blasto` file.

```sh
target/release/blasto build jira.blasto -o jira
export JIRA_ACCESS_TOKEN='sam@cafe.example:your-token'
export JIRA_URL='https://cafe.atlassian.net'
./jira
```

No AI is involved.

## Before a real call

Set `JIRA_URL` to your site and `JIRA_ACCESS_TOKEN` to your email, a colon and an API token. Jira refuses a search without a limit, so name a project, a person or a date.

## Point at a test server

Set `urlEnv` to the name of a variable that holds the base address. Tests can use `http://127.0.0.1` with a port. A live service must use `https`.

```text
searchIssues("project = CAFE", { urlEnv: "JIRA_URL", tokenEnv: "JIRA_ACCESS_TOKEN" })
```

## Reach the rest of Jira

`request` sends any method, path and body to Jira with the same token. Read the path in the service's own guide.

```text
request("GET", "/rest/api/3/myself", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | What it does |
| --- | --- |
| `searchIssues` | Search issues with a JQL question that names a limit, such as a project. |
| `getIssue` | Read one issue by ID. |
| `createIssue` | Create an issue from JSON. |
| `updateIssue` | Update an issue from JSON. |
| `commentIssue` | Add a comment to an issue. |
| `deleteIssue` | Delete an issue. |
| `request` | Call any path of Jira with your token and return the reply as text. |
| `requestBytes` | Call any path of Jira with your token and return a file as base64. |
| `requestFull` | Call any path of Jira with your token and return the status, the headers and the body as JSON. |

Every function returns the reply as text, or `OK` when the reply is empty. It accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"JIRA_ACCESS_TOKEN"` | The variable with the access token or password. |
| `account` | None | Someone's [connected account](oauth.md), in place of `tokenEnv`. |
| `urlEnv` | `"JIRA_URL"` | The variable with the base address. Default host: `JIRA_URL`. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a token here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a token, a password or a message body.
