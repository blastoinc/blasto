# Payments, messages and other services

**Source preview.** Your café takes a card payment, sends a text when the order is ready, and posts the day's menu to Slack. These modules call those services for you. The same program can run as a native app or as a Cloudflare Worker.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Look up a customer

You need a Stripe secret key. Save this program as `customer.blasto`.

```text
import { getCustomer } from "blasto:stripe";

function main(): void {
    console.log(getCustomer("cus_tea"));
}
```

Build it, give it the key, then run it.

```sh
target/release/blasto build customer.blasto -o customer
export STRIPE_SECRET_KEY='your-stripe-secret'
./customer
```

It prints the customer as JSON text. No AI is involved.

## Keep keys out of the code

Blasto never accepts a service key in a `.blasto` file. Every option holds the name of an environment variable, never its value.

```text
getCustomer("cus_tea", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE" })
```

`baseUrlEnv` names a variable with another web address. Use it for a local test server. The address must start with `https://`, or with `http://` on this computer.

The compiler rejects anything that does not look like a variable name and does not repeat it in the error. This check cannot spot every secret, so review your code before you share it.

`blasto run` and `blasto serve` remove some well-known keys, such as `OPENAI_API_KEY` and `GITHUB_TOKEN`, before they start your program. Pick your own name, such as `CAFE_TOKEN`, or build the program and start it yourself.

To act for many people, let each of them [connect their own account](oauth.md) with Slack, GitHub, HubSpot, Notion, Salesforce, Linear or Discord. Then pass `{ account: account }` in place of `tokenEnv`.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const customer = getCustomer("cus_tea")) {
    console.log(customer);
} else (const reason) {
    console.log(reason);
}
```

If the key is refused, the reason is `stripe refused the key or token. It may have expired`. If the key works but lacks a permission, the reason is `this stripe account, key or token may not do that`.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`, so you can test your backup.

By default a call tries again up to twice when the service is busy. Set `maxRetries` from 0 to 10. A Stripe call that changes something is sent once, unless you [give it a key](#charge-a-customer-once). A Twilio call that sends, buys or changes something is sent once unless you set `maxRetries`, so a lost reply does not text a customer twice.

## Choose a module

Each module returns the service reply as text. Bodies you send are JSON text, except Stripe and Twilio, which take the fields those services expect.

| Module | What it can do | Default key |
| --- | --- | --- |
| `blasto:stripe` | Customers, payments, refunds, saved cards, checkout, subscriptions and invoices. See [every Stripe call](#every-stripe-call). | `STRIPE_SECRET_KEY` |
| `blasto:slack` | `postMessage`, `updateMessage`, `listChannels`, `getUser` | `SLACK_BOT_TOKEN` |
| `blasto:twilio` | Texts, pictures, phone calls, phone numbers and sign-in codes. See [every Twilio call](#every-twilio-call). | `TWILIO_AUTH_TOKEN` and `TWILIO_ACCOUNT_SID` |
| `blasto:sendgrid` | `sendEmail` | `SENDGRID_API_KEY` |
| `blasto:resend` | `sendEmail`, `getEmail` | `RESEND_API_KEY` |
| `blasto:discord` | `sendMessage`, `getChannel`, `editMessage`, `deleteMessage`, `getMe` | `DISCORD_BOT_TOKEN` |
| `blasto:openai` | `chat`, `embeddings`, `listModels` | `OPENAI_API_KEY` |
| `blasto:anthropic` | `messages` | `ANTHROPIC_API_KEY` |
| `blasto:xai` | `chat`, `listModels` | `XAI_API_KEY` |
| `blasto:github` | `getRepo`, `listIssues`, `createIssue`, `getUser`, `listPulls` | `GITHUB_TOKEN` |
| `blasto:linear` | `query`, `createIssue`, `getIssue` | `LINEAR_API_KEY` |
| `blasto:notion` | `getPage`, `queryDatabase`, `createPage`, `search` | `NOTION_TOKEN` |
| `blasto:hubspot` | `getContact`, `createContact`, `updateContact`, `listContacts` | `HUBSPOT_ACCESS_TOKEN` |
| `blasto:salesforce` | `query`, `getRecord`, `createRecord`, `updateRecord` | `SALESFORCE_ACCESS_TOKEN` and `SALESFORCE_INSTANCE_URL` |

Every module also has `request`, `requestBytes` and `requestFull`, which [reach the rest of the service](#use-any-part-of-a-service).

Stripe calls that create or change something take a JSON object of fields. A field can also hold a list or another object. Twilio `sendSms` takes the destination, the sender and the message. The other Twilio calls that send fields take a JSON object like Stripe.

Salesforce has no default address. Set `SALESFORCE_INSTANCE_URL` to your instance, such as `https://cafe.my.salesforce.com`.

Some modules share a name, such as `chat`, `query`, `sendEmail`, `createIssue` or `getUser`. Use [local names](stdlib.md) or import those in separate files.

All of these modules work in native programs, native servers and Cloudflare Workers. A native program uses `reqwest`. A Worker uses Cloudflare's `fetch`.

## Use any part of a service

The named functions cover common jobs. `request` covers everything else. Give it a method, a path from the service's own guide and a JSON body. The module adds your key.

```text
import { request } from "blasto:slack";

function main(): void {
    console.log(request("POST", "/reactions.add", "{\"channel\":\"C123\",\"timestamp\":\"1.2\",\"name\":\"tea\"}"));
}
```

- The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body.
- A `GET` has no body, so put its values in the path, as in `/v1/customers?limit=3`.
- `requestBytes` returns a picture, sound or PDF as base64. It can be up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).
- Stripe and Twilio take fields in a form, and Blasto writes it from your JSON. For another kind of body, add a `Content-Type` header.
- A request that can change something is sent once, unless you set `maxRetries` or give Stripe an `idempotencyKey`.

Every function also takes `headers` for extra headers, such as `{ headers: { "anthropic-beta": "..." } }`, and `timeoutMs` for the time limit in milliseconds, up to 300,000. A server always stops after 4 seconds.

## Charge a customer once

A payment can succeed even when the reply gets lost. Name the order in `idempotencyKey`, and Stripe recognizes the second try instead of charging again.

```text
createPaymentIntent("{\"amount\":500,\"currency\":\"usd\"}", { idempotencyKey: "order-1042" })
```

With a key, Blasto tries again up to twice. Without one, a call that creates or changes something is sent once. If you set `maxRetries` without a key, Blasto follows it, so check your orders for duplicates.

## Every Stripe call

Use Stripe's own field names. A field can hold a list or another object, as in `{"items":[{"price":"price_tea"}]}`. Stripe's bracket names, such as `items[0][price]`, work too.

| Job | Functions |
| --- | --- |
| Customers | `createCustomer`, `getCustomer`, `updateCustomer` |
| Payments | `createPaymentIntent`, `getPaymentIntent`, `confirmPaymentIntent`, `capturePaymentIntent`, `cancelPaymentIntent`, `createRefund` |
| Saved cards | `createSetupIntent`, `getSetupIntent`, `getPaymentMethod`, `listPaymentMethods`, `attachPaymentMethod`, `detachPaymentMethod` |
| Checkout page | `createCheckoutSession`, `getCheckoutSession` |
| Subscriptions | `createSubscription`, `getSubscription`, `updateSubscription`, `cancelSubscription`, `createPortalSession` |
| Invoices | `createInvoiceItem`, `createInvoice`, `getInvoice`, `finalizeInvoice`, `payInvoice` |
| Connected accounts | `createTransfer`. Set `account` to act for another account, as in `{ account: "acct_tea" }`. |
| Card readers | `createConnectionToken` |

Set `apiVersion` to keep the same reply format when Stripe changes its default.

## Send a Slack message

```text
import { postMessage } from "blasto:slack";

function main(): void {
    console.log(postMessage("cafe", "Tea is ready"));
}
```

Give the program `SLACK_BOT_TOKEN` and run it. It prints Slack's JSON reply.

## Check a phone number with a code

Twilio Verify texts someone a code and checks what they type. Make a Verify service in Twilio first. Its ID starts with `VA`.

```text
startVerification("VA123", "+15555550100", "sms")
checkVerification("VA123", "+15555550100", "123456")
```

The second reply has `"status":"approved"` when the code is right. A wrong code also gives a normal reply, with the status `pending`, so always read the status. Use `call` instead of `sms` to have the code read aloud.

## Every Twilio call

Use Twilio's own field names, such as `To`, `From` and `Body`.

| Job | Functions |
| --- | --- |
| Messages | `sendSms`, `sendMessage`, `getMessage`, `listMessages` |
| Phone calls | `createCall`, `getCall`, `updateCall` |
| Phone numbers | `searchNumbers`, `buyNumber`, `listNumbers`, `updateNumber`, `releaseNumber` |
| Messaging services | `createMessagingService`, `listMessagingServices`, `addServiceNumber` |
| Sign-in codes | `startVerification`, `checkVerification` |

- To send pictures, add `MediaUrl` to `sendMessage`. Use a list for more than one.
- `searchNumbers("US", "415")` lists numbers for sale. Use `""` for any area code.
- `buyNumber` costs money each time it works.
- `request` reaches `api.twilio.com`. Name another Twilio product with `product`, as in `request("GET", "/v2/PhoneNumbers/+15555550100", "", { product: "lookups" })`. In a path under `/2010-04-01/Accounts/`, write `ACCOUNT` where your account ID goes.
- To use a local test server, set `TWILIO_API_BASE`, `TWILIO_MESSAGING_BASE` or `TWILIO_VERIFY_BASE`, or name your own variable in `baseUrlEnv`.

## Ask a model

`chat` and `messages` send the JSON body you write. They do not choose a model or write the prompt for you.

```text
import { chat } from "blasto:openai";

function main(): void {
    console.log(chat("{\"model\":\"gpt-4.1-mini\",\"messages\":[{\"role\":\"user\",\"content\":\"Name one tea.\"}]}"));
}
```

This is the AI step: the program sends that text to OpenAI and prints the reply. You still decide what to do with it.

See the [standard library](stdlib.md) for other modules, and [HTTP](http.md) if you need a service that is not in this list.
