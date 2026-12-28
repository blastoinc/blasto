# Connect someone's own account

**Source preview.** Sam books tables for two cafés, and each café has its own Google Calendar. With `blasto:oauth`, Sam presses a button, signs in to Google and says yes. Your program can then read that calendar, and Sam never tells you a password. Sam can do this again for the second café.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers. No AI is involved.

## Connect a calendar

Save this program as `calendars.blasto`. It keeps each account in a file with a name you choose.

```text
import { start, signInUrl, finish, fresh } from "blasto:oauth";
import { listEvents } from "blasto:gcalendar";
import { readText, writeText } from "blasto:fs";

function main(action: string, name: string, address: string): void {
    if (action === "connect") {
        const pending = start("google", "http://localhost:8080/connected", "https://www.googleapis.com/auth/calendar");
        writeText(`${name}.pending`, pending);
        console.log(signInUrl(pending));
    }
    if (action === "finish") {
        writeText(`${name}.account`, finish(readText(`${name}.pending`), address));
        console.log(`${name} is connected`);
    }
    if (action === "bookings") {
        const account = fresh(readText(`${name}.account`));
        writeText(`${name}.account`, account);
        console.log(listEvents("table", { account: account }));
    }
}
```

First, [create an OAuth client](https://developers.google.com/identity/protocols/oauth2/web-server) for a web application with Google. Turn on the Calendar API and add `http://localhost:8080/connected` as a redirect address. Google gives you an ID and a secret for your app. Then make a key that locks the accounts.

```sh
target/release/blasto build calendars.blasto -o calendars
export GOOGLE_CLIENT_ID='your-client-id'
export GOOGLE_CLIENT_SECRET='your-client-secret'
export OAUTH_KEY="$(openssl rand -base64 32)"
./calendars connect garden ""
```

It prints a long address that starts with `https://accounts.google.com/`. Open it, choose an account and say yes. The browser then goes to `http://localhost:8080/connected?...`. Nothing runs there yet, so the page stays empty. Copy its whole address and pass it on within 15 minutes.

```sh
./calendars finish garden 'http://localhost:8080/connected?state=...&code=...'
./calendars bookings garden ""
```

The first command prints `garden is connected`. The second one prints the bookings as JSON. Run all of it again with another name, such as `harbor`, to connect a second calendar. Both stay connected.

On your own website, a button starts the sign-in and the page at the return address calls `finish`. Nobody has to copy anything.

## How it works

1. `start` makes two secret codes for this one sign-in and locks them in a text. Keep that text with the visit of this person, for example in a database next to their session. Never use it for someone else.
2. `signInUrl` returns the page of the service.
3. `finish` checks that the answer belongs to this sign-in. Then it asks the service for a token and returns the **account**, one locked text.
4. `fresh` returns the account, and renews the token first if it has ended or ends within two minutes.
5. The `account` option of a module uses it for one call.

Save the account wherever you keep other data. It is useless without `OAUTH_KEY`, and no function gives you the token. Keep the key safe and the same everywhere your program runs. Without it, everyone has to sign in again.

## Give one person several accounts

An account is a text, so a person can have as many as you save. A table with one row for each works well.

| `person` | `label` | `account` |
| --- | --- | --- |
| `sam` | `Garden café` | the text from `finish` |
| `sam` | `Harbor café` | another text from `finish` |
| `ana` | `Inbox` | another text from `finish` |

Read an account only with the person who is signed in to your own site, as in `WHERE person = ? AND label = ?`. Otherwise one person could use the calendar of another one.

`describe` tells accounts apart without a token. It returns JSON with these fields.

| Field | What it holds |
| --- | --- |
| `service` | The service, such as `google`. |
| `site` | The shop, company or region, if you named one. |
| `scopes` | What you asked for in `start`. |
| `id` | The Slack workspace, Notion workspace, HubSpot account, Dropbox account, QuickBooks company, Jira site, DocuSign account or Xero organisation. Asana, Calendly, Figma, Square and TikTok name the person or shop. Empty for the others. |
| `until` | When the token ends, in milliseconds since 1970. Empty when it has no end. |

## Always save what `fresh` returns

Many services end the old lasting token when they give a new one. If you do not save the new account, the next renewal fails with `the sign-in has ended. Ask the person to sign in again`.

Two programs that renew the same account at the same moment can cause this too. Let one of them do it, for example inside a transaction that locks the row.

A person can also take back access at any time in the settings of the service. The reason is then the same.

## Read and send mail

[`blasto:imap`](imap.md) and [`blasto:smtp`](smtp.md) take a Google or Microsoft account too. A mail server also wants to know whose mail it is, so name the person's address in `user`.

```text
listMessages("tea", { account: account, user: "sam@cafe.test" })
send(mail, { account: account, user: "sam@cafe.test" })
```

Ask for these scopes in `start`.

| Service | Scopes |
| --- | --- |
| `google` | `https://mail.google.com/` |
| `microsoft` | `offline_access https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send` |

- The account goes to the mail server of Google or Microsoft by itself. `IMAP_URL` and `SMTP_URL` are not used.
- For another server, name a variable in `urlEnv`. Sending from a personal Outlook.com address needs `smtp://smtp-mail.outlook.com:587`.
- With Microsoft, use a separate account for mail. Do not mix these scopes with those of `outlook` or `mscalendar`.
- A company can turn off this kind of sending. A personal Outlook.com user must first allow IMAP in the mail settings.

If you only need Gmail or Outlook, [`blasto:gmail`](gmail.md) and [`blasto:outlook`](outlook.md) can do more.

## Choose a service

| Name | Modules that use the account | Variables for your app |
| --- | --- | --- |
| `google` | [`gmail`](gmail.md), [`gcalendar`](gcalendar.md), [`gcontacts`](gcontacts.md), [`gdocs`](gdocs.md), [`gsheets`](gsheets.md), [`gslides`](gslides.md), [`gdrive`](gdrive.md), [`youtube`](youtube.md), [`imap`](imap.md), [`smtp`](smtp.md) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| `microsoft` | [`outlook`](outlook.md), [`mscalendar`](mscalendar.md), [`onedrive`](onedrive.md), [`teams`](teams.md), [`imap`](imap.md), [`smtp`](smtp.md) | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` |
| `slack` | [`slack`](services.md) | `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` |
| `github` | [`github`](services.md) | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| `dropbox` | [`dropbox`](dropbox.md) | `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET` |
| `hubspot` | [`hubspot`](services.md) | `HUBSPOT_CLIENT_ID`, `HUBSPOT_CLIENT_SECRET` |
| `notion` | [`notion`](services.md) | `NOTION_CLIENT_ID`, `NOTION_CLIENT_SECRET` |
| `airtable` | [`airtable`](airtable.md) | `AIRTABLE_CLIENT_ID`, `AIRTABLE_CLIENT_SECRET` |
| `x` | [`x`](x.md) | `X_CLIENT_ID`, `X_CLIENT_SECRET` |
| `shopify` | [`shopify`](shopify.md) | `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` |
| `salesforce` | [`salesforce`](services.md) | `SALESFORCE_CLIENT_ID`, `SALESFORCE_CLIENT_SECRET` |
| `quickbooks` | [`quickbooks`](sdks.md) | `QUICKBOOKS_CLIENT_ID`, `QUICKBOOKS_CLIENT_SECRET` |
| `linear` | [`linear`](services.md) | `LINEAR_CLIENT_ID`, `LINEAR_CLIENT_SECRET` |
| `discord` | [`discord`](services.md) | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` |
| `asana` | [`asana`](asana.md) | `ASANA_CLIENT_ID`, `ASANA_CLIENT_SECRET` |
| `calendly` | [`calendly`](calendly.md) | `CALENDLY_CLIENT_ID`, `CALENDLY_CLIENT_SECRET` |
| `clickup` | [`clickup`](clickup.md) | `CLICKUP_CLIENT_ID`, `CLICKUP_CLIENT_SECRET` |
| `figma` | [`figma`](sdks.md) | `FIGMA_CLIENT_ID`, `FIGMA_CLIENT_SECRET` |
| `intercom` | [`intercom`](sdks.md) | `INTERCOM_CLIENT_ID`, `INTERCOM_CLIENT_SECRET` |
| `linkedin` | [`linkedin`](linkedin.md) | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` |
| `meta` | [`meta`](meta.md) | `META_CLIENT_ID`, `META_CLIENT_SECRET` |
| `reddit` | [`reddit`](reddit.md) | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` |
| `spotify` | [`spotify`](sdks.md) | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` |
| `square` | [`square`](square.md) | `SQUARE_CLIENT_ID`, `SQUARE_CLIENT_SECRET` |
| `tiktok` | [`tiktok`](tiktok.md) | `TIKTOK_CLIENT_ID`, `TIKTOK_CLIENT_SECRET` |
| `zendesk` | [`zendesk`](sdks.md) | `ZENDESK_CLIENT_ID`, `ZENDESK_CLIENT_SECRET` |
| `jira` | [`jira`](jira.md) | `JIRA_CLIENT_ID`, `JIRA_CLIENT_SECRET` |
| `docusign` | [`docusign`](docusign.md) | `DOCUSIGN_CLIENT_ID`, `DOCUSIGN_CLIENT_SECRET` |
| `xero` | [`xero`](sdks.md) | `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` |
| `coinbase` | [`coinbase`](sdks.md) | `COINBASE_CLIENT_ID`, `COINBASE_CLIENT_SECRET` |

An account works only with the modules in its row. Any other module refuses it before it sends anything.

A scope names one thing your app may do. Ask only for what you need, and write spaces between scopes for every service. Each service lists its scopes in its own guide. A few need something special.

- **Microsoft, Airtable and X.** Microsoft and X need the scope `offline_access` or `offline.access` for an account that lasts. Without it, the person has to sign in again after an hour or two. Airtable needs nothing extra.
- **Microsoft.** People from any company can sign in. Set `site` to the ID or the domain of one company to allow only that one.
- **Slack.** The scopes are for a bot. To act as the person instead, leave them empty and set `extra: "user_scope=chat:write"`.
- **Notion.** It has no scopes. Use `""`. The person picks the pages.
- **Shopify.** Set `site` to the name of the shop, as in `my-cafe` for `my-cafe.myshopify.com`. The account then calls that shop only.
- **Salesforce.** Set `site` to `test` for a sandbox, or to your own domain, as in `my-cafe.my`. The account calls the address that Salesforce names. Add the scope `refresh_token`.
- **QuickBooks.** The `id` from `describe` is the company ID that every call needs.
- **Jira.** Add the scope `offline_access`. If the person can use several sites, set `site` to one of them, as in `my-cafe` for `my-cafe.atlassian.net`. The account then calls that site.
- **DocuSign.** `finish` finds the default account of the person and its address, and every call goes there. Set `site` to `account-d` for a demo account.
- **Xero.** The person chooses one organisation, and each call names it. Add the scope `offline_access`.
- **Zendesk.** Set `site` to the name of the help desk, as in `my-cafe` for `my-cafe.zendesk.com`. The account calls that address only.
- **TikTok.** `TIKTOK_CLIENT_ID` holds what TikTok calls the client key.
- **Meta.** `finish` trades the first token for one of about 60 days. Meta gives no lasting token, so the person signs in again after that.
- **LinkedIn.** A sign-in lasts 60 days. Only some partners of LinkedIn can renew it.
- **Coinbase.** Add the scope `offline_access`. Leave out scopes that send money unless your app really needs them.
- **Calendly.** Name every scope that your calls need, such as `users:read scheduled_events:read`. With `""`, a new Calendly app connects but may do nothing. See [the list of scopes](https://developer.calendly.com/docs/authentication/scopes).
- **ClickUp and Intercom.** You choose what the app may do in their settings. Use `""` for the scopes. A customer of Intercom in Europe or Australia needs another sign-in page. Name a variable with its address in `signInUrlEnv`.

These rules were checked with local stand-in servers, not with a real account of each service. The Salesforce, QuickBooks and Xero rules could not be compared with their guides.

## End the access

`signOut` asks the service to end the access of your app. Then delete the account from your own data. Use `fresh` first, as here. Coinbase needs a token that still works.

```text
signOut(fresh(account))
```

Google, Slack, Dropbox, Notion, X, Linear, Discord, Asana, Calendly, Meta, Reddit, Square, TikTok, Zendesk, Xero and Coinbase offer this. For the others it fails with a reason that says where the person can remove your app.

## Function reference

| Function | What it does |
| --- | --- |
| `start(service, returnUrl, scopes)` | Begins a sign-in and returns the locked text to keep. The service is a fixed text from the table. |
| `signInUrl(pending)` | Returns the page where the person signs in. |
| `finish(pending, query)` | Checks the return address, or the part after its `?`, and returns the account. |
| `fresh(account)` | Returns the account, renewed if its token ends soon. |
| `describe(account)` | Returns JSON about the account, without a token. |
| `signOut(account)` | Asks the service to end the access. Returns `OK`. |

| Option | Works with | Use |
| --- | --- | --- |
| `site` | `start` | The shop, company or region of the person. |
| `extra` | `start` | More values for the sign-in page, as in `login_hint=sam%40cafe.test`. |
| `clientIdEnv` | All but `describe` | Another variable with the ID of your app. |
| `clientSecretEnv` | `finish`, `fresh`, `signOut` | Another variable with the secret of your app. |
| `renew` | `fresh` | `true` asks for a new token even if the old one still works. |
| `timeoutMs` | `finish`, `fresh`, `signOut` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |
| `signInUrlEnv`, `tokenUrlEnv` | `signInUrl`, and the three that call the service | A variable with another address, such as a local test server. |

- The return address must start with `https://`, except on this computer. Register the same address with the service.
- `OAUTH_KEY` is 32 bytes, in base64 or as 64 hex digits.
- With `account`, a module ignores its token variable. You cannot set `tokenEnv`, `accessTokenEnv`, `accountEnv` or `tenantEnv` in the same call.
- In a Worker, opening an account counts as one of the 20 outside calls.
- `blasto test` never opens a connection and never opens an account.

Reasons never include a token, a secret or the words of the service, only its short code.
