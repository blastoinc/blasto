# Web service modules

**Source preview.** Your cafe already keeps tickets, payments and deliveries in other services. These modules let a Blasto program ask those services for a record or send a small update. Each call uses the same web client as [`blasto:http`](http.md), so a native program and a Cloudflare Worker send the same request.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Look up the weather

You need an OpenWeather account and an API key. Save the key in an environment variable. Never write the key in the `.blasto` file.

Save this program as `weather.blasto`.

```text
import { current } from "blasto:openweather";

function main(): void {
    console.log(current("London"));
}
```

Build it, give it the key, then run it.

```sh
target/release/blasto build weather.blasto -o weather
export OPENWEATHER_KEY='your-api-key'
./weather
```

It prints the JSON reply from OpenWeather. A small sample looks like this.

```text
{"name":"London","weather":[{"main":"Clouds"}]}
```

The first build downloads Rust packages and can take a few minutes. No AI is involved. The program reads the key when it runs.

To try the same call against a mock server on your computer, set the base address too.

```sh
export OPENWEATHER_BASE_URL='http://127.0.0.1:8080'
```

## Use the rest of a service

Each module names a few common calls. `request` reaches everything else the service offers, with the same address and key. This asks OpenWeather about the air in London.

```text
import { request } from "blasto:openweather";

function main(): void {
    console.log(request("GET", "/data/2.5/air_pollution?lat=51.5&lon=-0.12", ""));
}
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Copy the path from the service's own guide, starting after the web address. The last input is the JSON to send, or empty text for none.

Use [`encode`](core-modules.md) from `blasto:url` for text that a person typed, so a space or `&` cannot change the path. `requestBytes` takes the same inputs and returns a picture, sound or PDF as base64. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

**`request` can do anything your key allows**, including deleting records or spending money. Give the key only the access your program needs.

## Keep keys out of the code

Every option holds the name of an environment variable, never its value.

```text
current("London", { tokenEnv: "CAFE_WEATHER_KEY", baseUrlEnv: "CAFE_WEATHER_URL" })
```

The compiler rejects anything that does not look like a variable name and does not repeat it in the error. This check cannot spot every secret, so review your code before you share it.

A Basic sign-in value is `name:password`. If the value has no colon, Blasto adds one, which is what EasyPost and Freshdesk expect for a key with an empty password.

For QuickBooks, Figma, Intercom, Spotify, Zendesk, Xero and Coinbase, each person can also [connect their own account](oauth.md). Then pass `{ account: account }` in place of `tokenEnv`.

## Sign in to Apple with a key file

Source preview. Apple gives you a private key file, not a token. Put the text of the whole file in an environment variable, add the IDs from the same page, and Blasto signs each request.

| Module | Key file | IDs |
| --- | --- | --- |
| `blasto:appstore` | `APPSTORE_PRIVATE_KEY` | `APPSTORE_ISSUER_ID`, `APPSTORE_KEY_ID`, `APPSTORE_BUNDLE_ID` |
| `blasto:apns` | `APNS_PRIVATE_KEY` | `APNS_TEAM_ID`, `APNS_KEY_ID` |
| `blasto:cloudkit` | `CLOUDKIT_PRIVATE_KEY` | `CLOUDKIT_KEY_ID` |

The code stays the same.

```text
console.log(lookupOrder("MNPQ1234"));
```

- To use other variables, name them with `privateKeyEnv`, `keyIdEnv`, `issuerIdEnv`, `bundleIdEnv` or `teamIdEnv`.
- A program without a key file sends the token from `tokenEnv`, as before. A call takes a token or a key file, not both.
- Apple refuses push tokens that change too often. A running program, or a Worker while it stays loaded, keeps one for up to 40 minutes.
- A CloudKit key works with the public database. For private records, use an API token and `webAuthTokenEnv`.
- In a Worker, signing counts as one of the 20 outside calls of a request.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const report = current("London")) {
    console.log(report);
} else (const reason) {
    console.log(reason);
}
```

When the service answers with a status outside 200 to 299, the reason is JSON such as `{"ok":false,"status":401,"code":"unauthorized"}`. Other failures keep a short text reason, such as a missing environment variable.

A path must start with one `/`, stay below the service's address and hold only plain characters. In `test`, every call fails with `the network is off in tests`. Use a backup so the test can still check what your program does next.

## Choose a module

Each module needs its own import. Two modules can share a name such as `track` or `listTickets`, so use [local names](stdlib.md) or import those in separate files.

| Module | What you can do | Default variables |
| --- | --- | --- |
| `blasto:appstore` | Read an App Store transaction, history, subscription or order. | `APPSTORE_PRIVATE_KEY` and [three IDs](#sign-in-to-apple-with-a-key-file), or `APPSTORE_TOKEN`; `APPSTORE_BASE_URL` |
| `blasto:apns` | Send a push notification to one device. | `APNS_PRIVATE_KEY` and [two IDs](#sign-in-to-apple-with-a-key-file), or `APNS_TOKEN`; `APNS_TOPIC`, `APNS_BASE_URL` |
| `blasto:applepay` | Start an Apple Pay merchant session. Apple needs [a certificate](#before-you-use-these-services) for this. | `APPLEPAY_TOKEN`, `APPLEPAY_BASE_URL` |
| `blasto:cloudkit` | Query, look up or change CloudKit records. | `CLOUDKIT_PRIVATE_KEY` and [its ID](#sign-in-to-apple-with-a-key-file), or `CLOUDKIT_TOKEN` (an API token); `CLOUDKIT_BASE_URL` |
| `blasto:quickbooks` | Read a company or invoice, create an invoice, or run a query. | `QUICKBOOKS_TOKEN`, `QUICKBOOKS_BASE_URL` |
| `blasto:xero` | Read the organisation, invoices or contacts, or create an invoice. | `XERO_TOKEN`, `XERO_TENANT_ID`, `XERO_BASE_URL` |
| `blasto:plaid` | Create a Link token, exchange a public token, or read accounts and transactions. | `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_BASE_URL` |
| `blasto:coinbase` | Read accounts or exchange rates, or send money. | `COINBASE_TOKEN`, `COINBASE_BASE_URL` |
| `blasto:zendesk` | Read, list, create or update tickets. Set `ZENDESK_BASE_URL` to your Zendesk site. | `ZENDESK_BASIC`, `ZENDESK_BASE_URL` |
| `blasto:intercom` | Read or create a contact, list conversations, or send a reply. | `INTERCOM_TOKEN`, `INTERCOM_BASE_URL` |
| `blasto:freshdesk` | Read, list, create or update tickets. Set `FRESHDESK_BASE_URL` to your Freshdesk site. | `FRESHDESK_BASIC`, `FRESHDESK_BASE_URL` |
| `blasto:shippo` | Create a shipment, read rates, buy a label, or track a parcel. | `SHIPPO_TOKEN`, `SHIPPO_BASE_URL` |
| `blasto:easypost` | Create or buy a shipment, or read and create a tracker. | `EASYPOST_KEY`, `EASYPOST_BASE_URL` |
| `blasto:ups` | Track a parcel, ask for a rate, or create a shipment. | `UPS_TOKEN`, `UPS_BASE_URL` |
| `blasto:fedex` | Track a parcel, ask for a rate, or create a shipment. | `FEDEX_TOKEN`, `FEDEX_BASE_URL` |
| `blasto:usps` | Track a parcel, ask for a rate, or create a label. | `USPS_TOKEN`, `USPS_PAYMENT_TOKEN`, `USPS_BASE_URL` |
| `blasto:mux` | Create or read a video asset or live stream. | `MUX_BASIC`, `MUX_BASE_URL` |
| `blasto:cloudinary` | Upload, read or delete an image. The first input is the cloud name. | `CLOUDINARY_BASIC`, `CLOUDINARY_BASE_URL` |
| `blasto:elevenlabs` | Turn text into speech, or list and read voices. Speech comes back as base64. | `ELEVENLABS_KEY`, `ELEVENLABS_BASE_URL` |
| `blasto:spotify` | Read a track, playlist or profile, or search for a track. | `SPOTIFY_TOKEN`, `SPOTIFY_BASE_URL` |
| `blasto:figma` | Read a file, nodes or comments, or post a comment. | `FIGMA_TOKEN`, `FIGMA_BASE_URL` |
| `blasto:gmaps` | Look up an address, a map point, a place or a route. | `GMAPS_KEY`, `GMAPS_BASE_URL` |
| `blasto:mapbox` | Geocode a place, reverse a point, or ask for driving directions. | `MAPBOX_TOKEN`, `MAPBOX_BASE_URL` |
| `blasto:openweather` | Read current weather, a forecast, or a place name. | `OPENWEATHER_KEY`, `OPENWEATHER_BASE_URL` |

`tokenEnv` names the token, key or Basic value. `baseUrlEnv` names the base address. Leave both out to use the defaults in the table. Plaid also takes `clientIdEnv`. APNs takes `topicEnv`. Xero takes `tenantEnv`. USPS takes `paymentTokenEnv` for a label.

Every function also takes these options.

| Option | What it does |
| --- | --- |
| `headers: { "X-Shop": "Main" }` | Sends extra headers. Never put a key here. The module already adds its own sign-in. |
| `maxRetries: 2` | Tries a busy service again, up to 10 times. A repeated request can act twice, so check the service's guide before you use it to send money or create a record. |
| `timeoutMs: 5000` | Stops waiting after this long, up to 300,000. A server always answers within 4 seconds. |

A module asks for a JSON reply and sends JSON. To send something else, name it with a `Content-Type` header.

## Function names

Every module has `request`, `requestBytes` and `requestFull`. These are the named calls.


- App Store: `getTransaction`, `getTransactionHistory`, `getSubscriptionStatuses`, `lookupOrder`
- APNs: `send`
- Apple Pay: `startSession`
- CloudKit: `queryRecords`, `lookupRecords`, `modifyRecords`
- QuickBooks: `getCompany`, `getInvoice`, `createInvoice`, `query`
- Xero: `getOrganisation`, `getInvoices`, `createInvoice`, `getContacts`
- Plaid: `createLinkToken`, `exchangePublicToken`, `getAccounts`, `getTransactions`
- Coinbase: `getAccounts`, `getAccount`, `sendMoney`, `getExchangeRates`
- Zendesk and Freshdesk: `getTicket`, `createTicket`, `listTickets`, `updateTicket`
- Intercom: `getContact`, `createContact`, `listConversations`, `reply`
- Shippo: `createShipment`, `getRates`, `createTransaction`, `getTracking`
- EasyPost: `createShipment`, `buyShipment`, `getTracker`, `createTracker`
- UPS, FedEx and USPS: `track`, `rate`, and `ship` or `createLabel`
- Mux: `createAsset`, `getAsset`, `createLiveStream`, `getLiveStream`
- Cloudinary: `upload`, `getResource`, `deleteResource`
- ElevenLabs: `textToSpeech`, `listVoices`, `getVoice`
- Spotify: `getTrack`, `search`, `getPlaylist`, `getMe`
- Figma: `getFile`, `getFileNodes`, `getComments`, `postComment`
- Google Maps: `geocode`, `reverseGeocode`, `computeRoutes`, `computeRouteMatrix`, `searchPlaces`, `getPlace`, `directions`, `distanceMatrix`
- Mapbox: `geocode`, `reverseGeocode`, `directions`
- OpenWeather: `current`, `forecast`, `geocode`

A create or update call takes JSON text. An id uses letters, digits and `- _ . : @`. Mapbox place names and coordinates can also use spaces and commas. A Cloudinary public id can include `/`.

## Before you use these services

- **Google Maps:** Google calls `directions` and `distanceMatrix` legacy services. Use `computeRoutes` and `computeRouteMatrix` in a new project. Each newer call returns a few common fields. For others, send an `X-Goog-FieldMask` header.
- **Apple push:** `send` marks a message as an `alert`. For another kind, send your own `apns-push-type` header. Apple accepts only HTTP/2, which a native program uses. Delivery from a Worker is untested.
- **Apple Pay:** Apple checks your merchant certificate, which this module cannot send yet. Set `APPLEPAY_BASE_URL` to a server of your own that adds it.
- **CloudKit:** Public records need only an API token. For a person's private records, use `request` and name their web token with `webAuthTokenEnv`.
- **Zendesk:** API tokens are being phased out. Create an OAuth token and name it with `oauthTokenEnv`.
- **USPS:** A label also needs a payment token in `USPS_PAYMENT_TOKEN`. The reply has several parts, with the PDF as base64.

## Use it in a web server or a Worker

A `@GET` route can call these modules. Build a native server with `serve`, or a Worker with `build --emit=worker`. The Worker uses Cloudflare's `fetch` and reads secrets from the Worker environment.

These modules work in native programs, native servers and Cloudflare Workers. They do not work in browser, CGI, assembly or non-desktop `--target` builds.
