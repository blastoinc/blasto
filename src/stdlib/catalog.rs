//! Human and agent reference for `blasto:*` modules, CLI commands and error codes.
//! Signatures and target support come from the module registry. Descriptions live
//! here so every dump stays in one compiler command.
use super::cli_docs::CLI;
use super::{Input, Module};
use serde::Serialize;

#[derive(Serialize)]
struct Targets {
    native: bool,
    workers: bool,
    wasi: bool,
    browser: bool,
}

#[derive(Serialize)]
struct FunctionDoc {
    name: &'static str,
    signature: String,
    inputs: Vec<String>,
    result: &'static str,
    description: &'static str,
    example: &'static str,
    targets: Targets,
}

#[derive(Serialize)]
struct OptionDoc {
    name: &'static str,
    description: &'static str,
}

#[derive(Serialize)]
struct ModuleDoc {
    name: String,
    summary: &'static str,
    example: String,
    guide: String,
    targets: Targets,
    options: Vec<OptionDoc>,
    functions: Vec<FunctionDoc>,
}

#[derive(Serialize)]
struct ErrorDoc {
    code: &'static str,
    description: &'static str,
    example: &'static str,
}

struct Note {
    module: &'static str,
    name: &'static str,
    result: &'static str,
    description: &'static str,
    example: &'static str,
    workers: Option<bool>,
}

const NATIVE: Targets = Targets {
    native: true,
    workers: false,
    wasi: false,
    browser: false,
};
const WORKER: Targets = Targets {
    native: true,
    workers: true,
    wasi: false,
    browser: false,
};

/// Module summaries. Keep these in registry order.
const MODULES: &[(&str, &str)] = &[
    (
        "http",
        "Send requests to web services and return the reply as text.",
    ),
    (
        "sql",
        "Read and change rows in PostgreSQL, MySQL, SQLite or Cloudflare D1.",
    ),
    (
        "postgres",
        "Read and change rows in PostgreSQL, or through a REST gateway.",
    ),
    (
        "mysql",
        "Read and change rows in MySQL, from your computer or a Worker.",
    ),
    ("mongodb", "Read and change documents in MongoDB."),
    (
        "redis",
        "Save small pieces of text under a name, or send any Redis command.",
    ),
    (
        "memcached",
        "Keep text for a short time so a program can reuse it.",
    ),
    (
        "kafka",
        "Send and read messages with Kafka, and manage topics and groups.",
    ),
    (
        "rabbitmq",
        "Send and read messages with RabbitMQ, and manage queues.",
    ),
    ("sqs", "Send, receive and delete messages on Amazon SQS."),
    (
        "aws",
        "Save files in S3, send messages with SQS and read secrets on AWS.",
    ),
    (
        "gcp",
        "Save files, send messages and read secrets on Google Cloud.",
    ),
    (
        "azure",
        "Save files, send messages and read secrets on Azure.",
    ),
    (
        "digitalocean",
        "Save files in Spaces and call the DigitalOcean API.",
    ),
    (
        "cloudflare",
        "Save files in R2, save text in Workers KV and call the Cloudflare API.",
    ),
    (
        "bunny",
        "Save text files in Bunny Storage and clear the delivery cache.",
    ),
    ("dropbox", "Save, read and list text files in Dropbox."),
    ("gdrive", "Save, read and find text files in Google Drive."),
    (
        "gmail",
        "Read the café inbox, save a draft and send a reply from Gmail.",
    ),
    ("gdocs", "Create a menu document and read its text back."),
    (
        "gsheets",
        "Read and write the prices on a café spreadsheet.",
    ),
    (
        "gslides",
        "Create a short slide deck for the daily specials.",
    ),
    ("gcalendar", "List today's bookings and add a new one."),
    ("gcontacts", "Find a customer and save a new contact."),
    (
        "outlook",
        "Read the café inbox, save a draft and send a reply from Outlook.",
    ),
    ("onedrive", "Save a menu file in OneDrive and read it back."),
    ("teams", "List teams and send a short message to a channel."),
    (
        "mscalendar",
        "List Outlook calendar events and add a booking.",
    ),
    (
        "imap",
        "Read a mailbox on an IMAP server, save drafts, move messages and send any other command.",
    ),
    (
        "smtp",
        "Send a message, a reply or a forward through an SMTP server.",
    ),
    (
        "fastmail",
        "Read the café inbox, save a draft and send a reply from Fastmail.",
    ),
    (
        "shopify",
        "List products and read an order from a Shopify shop.",
    ),
    (
        "woocommerce",
        "List products and read an order from a WooCommerce shop.",
    ),
    ("square", "List payments and save a customer in Square."),
    ("paypal", "Create a PayPal order and capture the payment."),
    ("amazon", "List Amazon orders and look up a catalog item."),
    ("x", "Search posts and publish a short update on X."),
    ("meta", "List posts and publish an update on a Meta page."),
    ("linkedin", "Read a LinkedIn profile and publish a post."),
    ("youtube", "Search videos and list playlists on YouTube."),
    ("tiktok", "List videos on a TikTok account."),
    ("reddit", "List posts and submit a post on Reddit."),
    ("airtable", "List and update rows in a café base."),
    ("asana", "List and update tasks in an Asana project."),
    ("jira", "Search and update issues in Jira."),
    ("clickup", "List and update tasks in ClickUp."),
    ("trello", "List boards and update cards in Trello."),
    ("calendly", "List Calendly events and cancel a booking."),
    (
        "docusign",
        "List envelopes and send a document for signature.",
    ),
    (
        "supabase",
        "Read and change tables through the Supabase REST API.",
    ),
    (
        "firebase",
        "Read and change documents through the Firebase REST API.",
    ),
    ("auth0", "Look up and create users through the Auth0 API."),
    ("clerk", "Look up and create users through the Clerk API."),
    ("s3", "Save, read and delete files in Amazon S3."),
    ("r2", "Save, read and delete files in Cloudflare R2."),
    ("datadog", "Send metrics, logs and events to Datadog."),
    ("sentry", "Send error reports to Sentry."),
    (
        "pagerduty",
        "Open, acknowledge and resolve PagerDuty alerts.",
    ),
    ("appstore", "Call the App Store from a Blasto program."),
    (
        "apns",
        "Call Apple Push Notification service from a Blasto program.",
    ),
    ("applepay", "Call Apple Pay from a Blasto program."),
    ("cloudkit", "Call CloudKit from a Blasto program."),
    ("quickbooks", "Call QuickBooks from a Blasto program."),
    ("xero", "Call Xero from a Blasto program."),
    ("plaid", "Call Plaid from a Blasto program."),
    ("coinbase", "Call Coinbase from a Blasto program."),
    ("zendesk", "Call Zendesk from a Blasto program."),
    ("intercom", "Call Intercom from a Blasto program."),
    ("freshdesk", "Call Freshdesk from a Blasto program."),
    ("shippo", "Call Shippo from a Blasto program."),
    ("easypost", "Call EasyPost from a Blasto program."),
    ("ups", "Call UPS from a Blasto program."),
    ("fedex", "Call FedEx from a Blasto program."),
    ("usps", "Call USPS from a Blasto program."),
    ("mux", "Call Mux from a Blasto program."),
    ("cloudinary", "Call Cloudinary from a Blasto program."),
    ("elevenlabs", "Call ElevenLabs from a Blasto program."),
    ("spotify", "Call Spotify from a Blasto program."),
    ("figma", "Call Figma from a Blasto program."),
    ("gmaps", "Call Google Maps from a Blasto program."),
    ("mapbox", "Call Mapbox from a Blasto program."),
    ("openweather", "Call OpenWeather from a Blasto program."),
    (
        "stripe",
        "Take card payments, run subscriptions and send invoices with Stripe.",
    ),
    ("slack", "Post, update and read messages in Slack."),
    (
        "twilio",
        "Send texts, make calls, manage numbers and check sign-in codes.",
    ),
    ("sendgrid", "Send an email with SendGrid."),
    (
        "resend",
        "Send an email with Resend and read the saved message.",
    ),
    ("discord", "Send, edit and delete messages in Discord."),
    (
        "openai",
        "Ask OpenAI for a chat reply, embeddings or the model list.",
    ),
    ("anthropic", "Ask Anthropic for a message reply."),
    ("xai", "Ask xAI for a chat reply or the model list."),
    (
        "github",
        "Read a GitHub repository, issues, pull requests and users.",
    ),
    ("linear", "Query Linear and create or read an issue."),
    ("notion", "Read, search and create Notion pages."),
    ("hubspot", "Read, create and update HubSpot contacts."),
    (
        "salesforce",
        "Query Salesforce and read, create or update a record.",
    ),
    (
        "cgi",
        "Read a URL-encoded POST form in a native CGI program.",
    ),
    (
        "fs",
        "Read and save files on the computer that runs the program.",
    ),
    ("path", "Join, split and tidy file paths as text."),
    (
        "env",
        "Read settings from the environment or a Worker's variables.",
    ),
    (
        "time",
        "Read the clock, write dates and pause for a short time.",
    ),
    ("json", "Find a value in JSON text and tidy the text."),
    ("regex", "Find and replace text with a pattern."),
    ("url", "Take a web address apart or build one."),
    ("compress", "Make long text smaller with gzip."),
    (
        "process",
        "Read arguments, run another program and set the exit code.",
    ),
    (
        "sync",
        "Keep values that every part of a running program can share.",
    ),
    (
        "crypto",
        "Hash, lock, sign and encode text, and make random values.",
    ),
    ("csv", "Read and write rows for a spreadsheet."),
    ("toml", "Read and write TOML settings as JSON text."),
    ("yaml", "Read and write YAML settings as JSON text."),
];

const OPTIONS: &[(&str, &str, &str)] = &[
    (
        "http",
        "headers",
        "Plain request headers. Put a name with a dash in quotes.",
    ),
    (
        "http",
        "bearerEnv",
        "The environment variable that holds a bearer token.",
    ),
    (
        "http",
        "headersEnv",
        "Headers whose values come from environment variables.",
    ),
    (
        "http",
        "idempotencyKey",
        "Text for the Idempotency-Key header. Every try sends the same text.",
    ),
    (
        "http",
        "followRedirects",
        "Go to the new address when a page has moved.",
    ),
    (
        "http",
        "maxRedirects",
        "How many redirects to follow. Setting this also turns redirects on.",
    ),
    (
        "http",
        "maxRetries",
        "How many more times to try after a failed request.",
    ),
    (
        "http",
        "retryDelayMs",
        "The first wait in milliseconds. It doubles on each retry.",
    ),
    (
        "http",
        "timeoutMs",
        "The time limit in milliseconds. It covers every try and wait.",
    ),
    (
        "sql",
        "urlEnv",
        "The variable with the database address. Native programs only.",
    ),
    ("sql", "binding", "The D1 binding name. Workers only."),
    (
        "postgres",
        "urlEnv",
        "The variable with the PostgreSQL address. Native programs only.",
    ),
    (
        "postgres",
        "restEnv",
        "The variable with the REST gateway address.",
    ),
    (
        "mysql",
        "urlEnv",
        "The variable with the MySQL address. Native programs only.",
    ),
    (
        "mysql",
        "restEnv",
        "The variable with the REST gateway address.",
    ),
    (
        "mysql",
        "binding",
        "The Hyperdrive binding name. Workers only.",
    ),
    (
        "mongodb",
        "uriEnv",
        "The variable with the MongoDB address.",
    ),
    (
        "mongodb",
        "databaseEnv",
        "The variable with the database name.",
    ),
    (
        "mongodb",
        "database",
        "The database name itself. Use it instead of databaseEnv.",
    ),
    (
        "mongodb",
        "restEnv",
        "The variable with the address of a REST gateway. It wins over uriEnv.",
    ),
    (
        "mongodb",
        "sort",
        "The order, such as `{\"price\":1}`. Use -1 for the highest first.",
    ),
    (
        "mongodb",
        "projection",
        "The fields to return, such as `{\"name\":1}`.",
    ),
    (
        "mongodb",
        "limit",
        "The most documents to return.",
    ),
    (
        "mongodb",
        "skip",
        "How many documents to pass over first.",
    ),
    (
        "mongodb",
        "upsert",
        "Add a document when none matches.",
    ),
    (
        "redis",
        "urlEnv",
        "The variable with the Redis address. A Worker that has it uses Redis.",
    ),
    ("redis", "binding", "The KV binding name for get, set, del and exists. Workers only."),
    (
        "redis",
        "ttlSeconds",
        "How many seconds to keep a value. For set only.",
    ),
    (
        "memcached",
        "urlEnv",
        "The variable with the Memcached address.",
    ),
    (
        "memcached",
        "ttlSeconds",
        "How many seconds to keep a value, from 1 to 2592000.",
    ),
    ("memcached", "base64", "The value of command is a file as base64 text."),
    ("memcached", "amount", "How much to add or take away. The default is 1."),
    ("kafka", "urlEnv", "The variable with the Kafka servers. The default is KAFKA_BROKERS."),
    ("kafka", "restEnv", "The variable with the REST gateway address."),
    ("kafka", "userEnv", "The variable with the user name. The default is KAFKA_USER."),
    ("kafka", "passwordEnv", "The variable with the password. The default is KAFKA_PASSWORD."),
    ("kafka", "accessTokenEnv", "The variable with an access token, used in place of a password."),
    ("kafka", "key", "Keep messages with the same key in order, in one partition."),
    ("kafka", "headers", "Extra details for the message as a JSON object."),
    ("kafka", "partition", "Use only this numbered part of the topic."),
    ("kafka", "group", "Start after the messages that this group already read. consume also saves the new place."),
    ("kafka", "offset", "Start at this number, written in quotes."),
    ("kafka", "limit", "The most messages to return."),
    ("kafka", "waitMs", "How long to wait for a new message if none is there yet."),
    ("kafka", "partitions", "How many parts a new topic has."),
    ("kafka", "copies", "How many servers keep a copy of a new topic."),
    ("kafka", "server", "Send the request to the server with this number."),
    ("rabbitmq", "urlEnv", "The variable with the RabbitMQ address. The default is RABBITMQ_URL."),
    ("rabbitmq", "restEnv", "The variable with the REST gateway address."),
    ("rabbitmq", "apiEnv", "The variable with the address of the management API. The default is RABBITMQ_API_URL."),
    ("rabbitmq", "properties", "Details for the message as a JSON object, such as headers or expiration."),
    ("rabbitmq", "settings", "Extra settings as a JSON object, such as x-message-ttl."),
    ("rabbitmq", "offset", "Where to start in a stream, such as first or a number in quotes."),
    ("rabbitmq", "limit", "The most messages to return, up to 1000. The default is 100."),
    ("rabbitmq", "waitMs", "How long to wait for a message or an answer."),
    ("rabbitmq", "headers", "Extra headers as names and text values. Never put a password here."),
    ("rabbitmq", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("rabbitmq", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "sqs",
        "urlEnv",
        "The variable with the AWS region. Without it, the address of the queue decides.",
    ),
    (
        "sqs",
        "restEnv",
        "The variable with a local SQS address for tests.",
    ),
    ("aws", "regionEnv", "The variable with the AWS region."),
    ("aws", "signAs", "The service name for the signature, if the address does not show it."),
    ("aws", "headers", "Extra headers for request and requestBytes, such as Cache-Control. Never put a key here."),
    ("aws", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("aws", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    ("gcp", "scope", "What the token of request is good for, if a service needs more than the usual one."),
    ("gcp", "headers", "Extra headers for request and requestBytes, such as Accept. Never put a key here."),
    ("gcp", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("gcp", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    ("azure", "scope", "What the token of request is good for, if Blasto does not know the service."),
    ("azure", "headers", "Extra headers for request and requestBytes, such as Accept. Never put a key here."),
    ("azure", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("azure", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    ("sqs", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("sqs", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "gcp",
        "projectEnv",
        "The variable with the Google Cloud project ID.",
    ),
    (
        "azure",
        "accountEnv",
        "The variable with the storage account name.",
    ),
    (
        "azure",
        "vaultUrlEnv",
        "The variable with the Key Vault address.",
    ),
    (
        "digitalocean",
        "tokenEnv",
        "The variable with the DigitalOcean API token.",
    ),
    (
        "digitalocean",
        "regionEnv",
        "The variable with the Spaces region.",
    ),
    ("digitalocean", "headers", "Extra headers for the four general calls, such as request. Never put a token here."),
    ("digitalocean", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("digitalocean", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    (
        "cloudflare",
        "tokenEnv",
        "The variable with the Cloudflare API token.",
    ),
    (
        "cloudflare",
        "accountIdEnv",
        "The variable with the Cloudflare account ID.",
    ),
    (
        "cloudflare",
        "bucketEnv",
        "The variable with the R2 bucket name.",
    ),
    (
        "cloudflare",
        "namespaceEnv",
        "The variable with the KV namespace ID.",
    ),
    (
        "cloudflare",
        "binding",
        "The R2 or KV binding name. Workers only.",
    ),
    ("cloudflare", "headers", "Extra headers for request and requestBytes. Never put a token here."),
    ("cloudflare", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("cloudflare", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    (
        "bunny",
        "accessKeyEnv",
        "The variable with the Bunny Storage password.",
    ),
    (
        "bunny",
        "apiKeyEnv",
        "The variable with the bunny.net API key.",
    ),
    (
        "bunny",
        "zoneEnv",
        "The variable with the storage zone name.",
    ),
    (
        "bunny",
        "regionEnv",
        "The variable with the storage region.",
    ),
    ("bunny", "streamKeyEnv", "The variable with the key of a Bunny Stream library. For request and requestBytes."),
    ("bunny", "headers", "Extra headers for request and requestBytes. Never put a token here."),
    ("bunny", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("bunny", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    (
        "dropbox",
        "tokenEnv",
        "The variable with the Dropbox access token.",
    ),
    ("dropbox", "headers", "Extra headers for request and requestBytes. Never put a token here."),
    ("dropbox", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("dropbox", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    (
        "gdrive",
        "tokenEnv",
        "The variable with the Google Drive access token.",
    ),
    ("gdrive", "headers", "Extra headers for request and requestBytes. Never put a token here."),
    ("gdrive", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("gdrive", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    (
        "gmail",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("gmail", "urlEnv", "The variable with the base address."),
    ("gmail", "headers", "Extra headers as names and text values. Never put a token here."),
    ("gmail", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("gmail", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "gdocs",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("gdocs", "urlEnv", "The variable with the base address."),
    ("gdocs", "headers", "Extra headers as names and text values. Never put a token here."),
    ("gdocs", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("gdocs", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "gsheets",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("gsheets", "urlEnv", "The variable with the base address."),
    ("gsheets", "headers", "Extra headers as names and text values. Never put a token here."),
    ("gsheets", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("gsheets", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "gslides",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("gslides", "urlEnv", "The variable with the base address."),
    ("gslides", "headers", "Extra headers as names and text values. Never put a token here."),
    ("gslides", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("gslides", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "gcalendar",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("gcalendar", "urlEnv", "The variable with the base address."),
    ("gcalendar", "headers", "Extra headers as names and text values. Never put a token here."),
    ("gcalendar", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("gcalendar", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "gcontacts",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("gcontacts", "urlEnv", "The variable with the base address."),
    ("gcontacts", "headers", "Extra headers as names and text values. Never put a token here."),
    ("gcontacts", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("gcontacts", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "outlook",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("outlook", "urlEnv", "The variable with the base address."),
    ("outlook", "headers", "Extra headers as names and text values. Never put a token here."),
    ("outlook", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("outlook", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "onedrive",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("onedrive", "urlEnv", "The variable with the base address."),
    ("onedrive", "headers", "Extra headers as names and text values. Never put a token here."),
    ("onedrive", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("onedrive", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "teams",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("teams", "urlEnv", "The variable with the base address."),
    ("teams", "headers", "Extra headers as names and text values. Never put a token here."),
    ("teams", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("teams", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "mscalendar",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    (
        "mscalendar",
        "urlEnv",
        "The variable with the base address.",
    ),
    ("mscalendar", "headers", "Extra headers as names and text values. Never put a token here."),
    ("mscalendar", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("mscalendar", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "imap",
        "tokenEnv",
        "The variable with the password.",
    ),
    ("imap", "urlEnv", "The variable with the mail server address."),
    (
        "imap",
        "userEnv",
        "The variable with the mailbox user name.",
    ),
    ("imap", "accessTokenEnv", "The variable with an access token, to use instead of a password."),
    ("imap", "folder", "The folder to work in, instead of the inbox."),
    ("imap", "uid", "Use lasting IDs that never come to mean another message."),
    (
        "smtp",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("smtp", "urlEnv", "The variable with the mail server address."),
    (
        "smtp",
        "userEnv",
        "The variable with the mailbox user name.",
    ),
    (
        "fastmail",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("fastmail", "urlEnv", "The variable with the base address."),
    ("fastmail", "headers", "Extra headers as names and text values. Never put a token here."),
    ("fastmail", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("fastmail", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "shopify",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("shopify", "urlEnv", "The variable with the base address."),
    ("shopify", "headers", "Extra headers as names and text values. Never put a token here."),
    ("shopify", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("shopify", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "woocommerce",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    (
        "woocommerce",
        "urlEnv",
        "The variable with the base address.",
    ),
    ("woocommerce", "headers", "Extra headers as names and text values. Never put a token here."),
    ("woocommerce", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("woocommerce", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "square",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("square", "urlEnv", "The variable with the base address."),
    ("square", "headers", "Extra headers as names and text values. Never put a token here."),
    ("square", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("square", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "paypal",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("paypal", "urlEnv", "The variable with the base address."),
    ("paypal", "headers", "Extra headers as names and text values. Never put a token here."),
    ("paypal", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("paypal", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "amazon",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("amazon", "urlEnv", "The variable with the base address."),
    ("amazon", "marketplaceEnv", "The variable with the marketplace ID. The default is AMAZON_MARKETPLACE_ID."),
    ("amazon", "headers", "Extra headers as names and text values. Never put a token here."),
    ("amazon", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("amazon", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "x",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("x", "urlEnv", "The variable with the base address."),
    ("x", "headers", "Extra headers as names and text values. Never put a token here."),
    ("x", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("x", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "meta",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("meta", "urlEnv", "The variable with the base address."),
    ("meta", "headers", "Extra headers as names and text values. Never put a token here."),
    ("meta", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("meta", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "linkedin",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("linkedin", "urlEnv", "The variable with the base address."),
    ("linkedin", "headers", "Extra headers as names and text values. Never put a token here."),
    ("linkedin", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("linkedin", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "youtube",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("youtube", "urlEnv", "The variable with the base address."),
    ("youtube", "headers", "Extra headers as names and text values. Never put a token here."),
    ("youtube", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("youtube", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "tiktok",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("tiktok", "urlEnv", "The variable with the base address."),
    ("tiktok", "headers", "Extra headers as names and text values. Never put a token here."),
    ("tiktok", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("tiktok", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "reddit",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("reddit", "urlEnv", "The variable with the base address."),
    ("reddit", "headers", "Extra headers as names and text values. Never put a token here."),
    ("reddit", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("reddit", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "airtable",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("airtable", "urlEnv", "The variable with the base address."),
    ("airtable", "headers", "Extra headers as names and text values. Never put a token here."),
    ("airtable", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("airtable", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "asana",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("asana", "urlEnv", "The variable with the base address."),
    ("asana", "headers", "Extra headers as names and text values. Never put a token here."),
    ("asana", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("asana", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "jira",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("jira", "urlEnv", "The variable with the base address."),
    ("jira", "headers", "Extra headers as names and text values. Never put a token here."),
    ("jira", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("jira", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "clickup",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("clickup", "urlEnv", "The variable with the base address."),
    ("clickup", "headers", "Extra headers as names and text values. Never put a token here."),
    ("clickup", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("clickup", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "trello",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("trello", "urlEnv", "The variable with the base address."),
    ("trello", "keyEnv", "The variable with the Trello API key. The default is TRELLO_API_KEY."),
    ("trello", "headers", "Extra headers as names and text values. Never put a token here."),
    ("trello", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("trello", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "calendly",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("calendly", "urlEnv", "The variable with the base address."),
    ("calendly", "headers", "Extra headers as names and text values. Never put a token here."),
    ("calendly", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("calendly", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "docusign",
        "tokenEnv",
        "The variable with the access token or password.",
    ),
    ("docusign", "urlEnv", "The variable with the base address."),
    ("docusign", "accountEnv", "The variable with the account ID. The default is DOCUSIGN_ACCOUNT_ID."),
    ("docusign", "headers", "Extra headers as names and text values. Never put a token here."),
    ("docusign", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("docusign", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "supabase",
        "endpointEnv",
        "The variable with the Supabase project address.",
    ),
    (
        "supabase",
        "tokenEnv",
        "The variable with the Supabase API key.",
    ),
    ("supabase", "headers", "Extra headers as names and text values. Never put a token here."),
    ("supabase", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("supabase", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "supabase",
        "extraEnv",
        "The variable with the database schema name.",
    ),
    (
        "firebase",
        "endpointEnv",
        "The variable with the Firebase database address.",
    ),
    (
        "firebase",
        "tokenEnv",
        "The variable with the Firebase access token.",
    ),
    ("firebase", "headers", "Extra headers as names and text values. Never put a token here."),
    ("firebase", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("firebase", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "auth0",
        "endpointEnv",
        "The variable with the Auth0 domain.",
    ),
    (
        "auth0",
        "tokenEnv",
        "The variable with the Auth0 management token.",
    ),
    ("auth0", "headers", "Extra headers as names and text values. Never put a token here."),
    ("auth0", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("auth0", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "clerk",
        "endpointEnv",
        "The variable with the Clerk API address.",
    ),
    (
        "clerk",
        "tokenEnv",
        "The variable with the Clerk secret key.",
    ),
    ("clerk", "headers", "Extra headers as names and text values. Never put a token here."),
    ("clerk", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("clerk", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "s3",
        "urlEnv",
        "The variable with the AWS region.",
    ),
    (
        "s3",
        "restEnv",
        "The variable with a local S3 address for tests.",
    ),
    (
        "r2",
        "urlEnv",
        "The variable with the bucket name, or the R2 binding of a Worker.",
    ),
    ("r2", "restEnv", "The variable with the R2 address."),
    ("r2", "headers", "Extra headers for put, request and requestBytes, such as Cache-Control. Never put a key here."),
    ("r2", "maxRetries", "How many more times request tries a busy service, from 0 to 10. A repeated request can act twice."),
    ("r2", "timeoutMs", "The time limit of request in milliseconds, up to 300000."),
    ("s3", "headers", "Extra headers, such as Cache-Control. Never put a key here."),
    ("s3", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("s3", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "datadog",
        "endpointEnv",
        "The variable with the Datadog API address.",
    ),
    (
        "datadog",
        "tokenEnv",
        "The variable with the Datadog API key.",
    ),
    ("datadog", "headers", "Extra headers as names and text values. Never put a token here."),
    ("datadog", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("datadog", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "datadog",
        "extraEnv",
        "The variable with the Datadog application key.",
    ),
    (
        "sentry",
        "endpointEnv",
        "The variable with the Sentry API address.",
    ),
    (
        "sentry",
        "tokenEnv",
        "The variable with the Sentry auth token.",
    ),
    ("sentry", "headers", "Extra headers as names and text values. Never put a token here."),
    ("sentry", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("sentry", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("sentry", "extraEnv", "The variable with the Sentry DSN."),
    (
        "pagerduty",
        "endpointEnv",
        "The variable with the PagerDuty API address.",
    ),
    (
        "pagerduty",
        "tokenEnv",
        "The variable with the PagerDuty API token.",
    ),
    ("pagerduty", "headers", "Extra headers as names and text values. Never put a token here."),
    ("pagerduty", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("pagerduty", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "pagerduty",
        "extraEnv",
        "The variable with the PagerDuty routing key.",
    ),
    (
        "stripe",
        "tokenEnv",
        "The variable with the Stripe secret key.",
    ),
    (
        "stripe",
        "baseUrlEnv",
        "The variable with another Stripe address for a local test server.",
    ),
    (
        "stripe",
        "maxRetries",
        "How many more times to try after a failed Stripe call. A POST without idempotencyKey is sent once unless you set this.",
    ),
    (
        "stripe",
        "idempotencyKey",
        "Text that lets Stripe recognize the same request, so it never charges twice.",
    ),
    (
        "stripe",
        "account",
        "The connected Stripe account that the call acts for.",
    ),
    (
        "stripe",
        "apiVersion",
        "The Stripe API version that shapes the reply.",
    ),
    ("stripe", "headers", "Extra headers as names and text values. Never put a key here."),
    ("stripe", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "slack",
        "tokenEnv",
        "The variable with the Slack bot token.",
    ),
    (
        "slack",
        "baseUrlEnv",
        "The variable with another Slack address for a local test server.",
    ),
    (
        "slack",
        "maxRetries",
        "How many more times to try after a failed Slack call.",
    ),
    ("slack", "headers", "Extra headers as names and text values. Never put a key here."),
    ("slack", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "twilio",
        "tokenEnv",
        "The variable with the Twilio auth token.",
    ),
    (
        "twilio",
        "baseUrlEnv",
        "The variable with another Twilio address for a local test server.",
    ),
    (
        "twilio",
        "accountEnv",
        "The variable with the Twilio account SID.",
    ),
    (
        "twilio",
        "maxRetries",
        "How many more times to try after a failed Twilio call.",
    ),
    ("twilio", "product", "The start of the address of another Twilio product, such as lookups for lookups.twilio.com."),
    ("twilio", "headers", "Extra headers as names and text values. Never put a key here."),
    ("twilio", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "sendgrid",
        "tokenEnv",
        "The variable with the SendGrid API key.",
    ),
    (
        "sendgrid",
        "baseUrlEnv",
        "The variable with another SendGrid address for a local test server.",
    ),
    (
        "sendgrid",
        "maxRetries",
        "How many more times to try after a failed SendGrid call.",
    ),
    ("sendgrid", "headers", "Extra headers as names and text values. Never put a key here."),
    ("sendgrid", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "resend",
        "tokenEnv",
        "The variable with the Resend API key.",
    ),
    (
        "resend",
        "baseUrlEnv",
        "The variable with another Resend address for a local test server.",
    ),
    (
        "resend",
        "maxRetries",
        "How many more times to try after a failed Resend call.",
    ),
    ("resend", "headers", "Extra headers as names and text values. Never put a key here."),
    ("resend", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "discord",
        "tokenEnv",
        "The variable with the Discord bot token.",
    ),
    (
        "discord",
        "baseUrlEnv",
        "The variable with another Discord address for a local test server.",
    ),
    (
        "discord",
        "maxRetries",
        "How many more times to try after a failed Discord call.",
    ),
    ("discord", "headers", "Extra headers as names and text values. Never put a key here."),
    ("discord", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "openai",
        "tokenEnv",
        "The variable with the OpenAI API key.",
    ),
    (
        "openai",
        "baseUrlEnv",
        "The variable with another OpenAI address for a local test server.",
    ),
    (
        "openai",
        "maxRetries",
        "How many more times to try after a failed OpenAI call.",
    ),
    ("openai", "headers", "Extra headers as names and text values. Never put a key here."),
    ("openai", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "anthropic",
        "tokenEnv",
        "The variable with the Anthropic API key.",
    ),
    (
        "anthropic",
        "baseUrlEnv",
        "The variable with another Anthropic address for a local test server.",
    ),
    (
        "anthropic",
        "maxRetries",
        "How many more times to try after a failed Anthropic call.",
    ),
    ("anthropic", "headers", "Extra headers as names and text values. Never put a key here."),
    ("anthropic", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("xai", "tokenEnv", "The variable with the xAI API key."),
    (
        "xai",
        "baseUrlEnv",
        "The variable with another xAI address for a local test server.",
    ),
    (
        "xai",
        "maxRetries",
        "How many more times to try after a failed xAI call.",
    ),
    ("xai", "headers", "Extra headers as names and text values. Never put a key here."),
    ("xai", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("github", "tokenEnv", "The variable with the GitHub token."),
    (
        "github",
        "baseUrlEnv",
        "The variable with another GitHub address for a local test server.",
    ),
    (
        "github",
        "maxRetries",
        "How many more times to try after a failed GitHub call.",
    ),
    ("github", "headers", "Extra headers as names and text values. Never put a key here."),
    ("github", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "linear",
        "tokenEnv",
        "The variable with the Linear API key.",
    ),
    (
        "linear",
        "baseUrlEnv",
        "The variable with another Linear address for a local test server.",
    ),
    (
        "linear",
        "maxRetries",
        "How many more times to try after a failed Linear call.",
    ),
    ("linear", "headers", "Extra headers as names and text values. Never put a key here."),
    ("linear", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("notion", "tokenEnv", "The variable with the Notion token."),
    (
        "notion",
        "baseUrlEnv",
        "The variable with another Notion address for a local test server.",
    ),
    (
        "notion",
        "maxRetries",
        "How many more times to try after a failed Notion call.",
    ),
    ("notion", "headers", "Extra headers as names and text values. Never put a key here."),
    ("notion", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "hubspot",
        "tokenEnv",
        "The variable with the HubSpot access token.",
    ),
    (
        "hubspot",
        "baseUrlEnv",
        "The variable with another HubSpot address for a local test server.",
    ),
    (
        "hubspot",
        "maxRetries",
        "How many more times to try after a failed HubSpot call.",
    ),
    ("hubspot", "headers", "Extra headers as names and text values. Never put a key here."),
    ("hubspot", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "salesforce",
        "tokenEnv",
        "The variable with the Salesforce access token.",
    ),
    (
        "salesforce",
        "baseUrlEnv",
        "The variable with the Salesforce instance address.",
    ),
    (
        "salesforce",
        "maxRetries",
        "How many more times to try after a failed Salesforce call.",
    ),
    ("salesforce", "headers", "Extra headers as names and text values. Never put a key here."),
    ("salesforce", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    (
        "crypto",
        "keyEnv",
        "The variable with the key. encrypt and decrypt need 32 bytes in base64 or hex. signJwt needs a private key in PEM.",
    ),
    ("apns", "tokenEnv", "The variable with the Apple Push Notification service token or key."),
    ("apns", "baseUrlEnv", "The variable with another Apple Push Notification service address, such as a local test server."),
    ("apns", "headers", "Extra headers as names and text values. Never put a key here."),
    ("apns", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("apns", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("apns", "topicEnv", "The variable with the app bundle ID sent as the push topic."),
    ("applepay", "tokenEnv", "The variable with the Apple Pay token or key."),
    ("applepay", "baseUrlEnv", "The variable with another Apple Pay address, such as a local test server."),
    ("applepay", "headers", "Extra headers as names and text values. Never put a key here."),
    ("applepay", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("applepay", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("appstore", "tokenEnv", "The variable with the the App Store token or key."),
    ("appstore", "baseUrlEnv", "The variable with another the App Store address, such as a local test server."),
    ("appstore", "headers", "Extra headers as names and text values. Never put a key here."),
    ("appstore", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("appstore", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("cloudinary", "tokenEnv", "The variable with the Cloudinary token or key."),
    ("cloudinary", "baseUrlEnv", "The variable with another Cloudinary address, such as a local test server."),
    ("cloudinary", "headers", "Extra headers as names and text values. Never put a key here."),
    ("cloudinary", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("cloudinary", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("cloudkit", "tokenEnv", "The variable with the CloudKit token or key."),
    ("cloudkit", "baseUrlEnv", "The variable with another CloudKit address, such as a local test server."),
    ("cloudkit", "webAuthTokenEnv", "The variable with the web token of a signed-in person, for private records."),
    ("cloudkit", "headers", "Extra headers as names and text values. Never put a key here."),
    ("cloudkit", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("cloudkit", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("coinbase", "tokenEnv", "The variable with the Coinbase token or key."),
    ("coinbase", "baseUrlEnv", "The variable with another Coinbase address, such as a local test server."),
    ("coinbase", "headers", "Extra headers as names and text values. Never put a key here."),
    ("coinbase", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("coinbase", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("easypost", "tokenEnv", "The variable with the EasyPost token or key."),
    ("easypost", "baseUrlEnv", "The variable with another EasyPost address, such as a local test server."),
    ("easypost", "headers", "Extra headers as names and text values. Never put a key here."),
    ("easypost", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("easypost", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("elevenlabs", "tokenEnv", "The variable with the ElevenLabs token or key."),
    ("elevenlabs", "baseUrlEnv", "The variable with another ElevenLabs address, such as a local test server."),
    ("elevenlabs", "headers", "Extra headers as names and text values. Never put a key here."),
    ("elevenlabs", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("elevenlabs", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("fedex", "tokenEnv", "The variable with the FedEx token or key."),
    ("fedex", "baseUrlEnv", "The variable with another FedEx address, such as a local test server."),
    ("fedex", "headers", "Extra headers as names and text values. Never put a key here."),
    ("fedex", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("fedex", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("figma", "tokenEnv", "The variable with the Figma token or key."),
    ("figma", "baseUrlEnv", "The variable with another Figma address, such as a local test server."),
    ("figma", "headers", "Extra headers as names and text values. Never put a key here."),
    ("figma", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("figma", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("freshdesk", "tokenEnv", "The variable with the Freshdesk token or key."),
    ("freshdesk", "baseUrlEnv", "The variable with another Freshdesk address, such as a local test server."),
    ("freshdesk", "headers", "Extra headers as names and text values. Never put a key here."),
    ("freshdesk", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("freshdesk", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("gmaps", "tokenEnv", "The variable with the Google Maps token or key."),
    ("gmaps", "baseUrlEnv", "The variable with another Google Maps address, such as a local test server."),
    ("gmaps", "headers", "Extra headers as names and text values. Never put a key here."),
    ("gmaps", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("gmaps", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("intercom", "tokenEnv", "The variable with the Intercom token or key."),
    ("intercom", "baseUrlEnv", "The variable with another Intercom address, such as a local test server."),
    ("intercom", "headers", "Extra headers as names and text values. Never put a key here."),
    ("intercom", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("intercom", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("mapbox", "tokenEnv", "The variable with the Mapbox token or key."),
    ("mapbox", "baseUrlEnv", "The variable with another Mapbox address, such as a local test server."),
    ("mapbox", "headers", "Extra headers as names and text values. Never put a key here."),
    ("mapbox", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("mapbox", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("mux", "tokenEnv", "The variable with the Mux token or key."),
    ("mux", "baseUrlEnv", "The variable with another Mux address, such as a local test server."),
    ("mux", "headers", "Extra headers as names and text values. Never put a key here."),
    ("mux", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("mux", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("openweather", "tokenEnv", "The variable with the OpenWeather token or key."),
    ("openweather", "baseUrlEnv", "The variable with another OpenWeather address, such as a local test server."),
    ("openweather", "headers", "Extra headers as names and text values. Never put a key here."),
    ("openweather", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("openweather", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("plaid", "tokenEnv", "The variable with the Plaid token or key."),
    ("plaid", "baseUrlEnv", "The variable with another Plaid address, such as a local test server."),
    ("plaid", "headers", "Extra headers as names and text values. Never put a key here."),
    ("plaid", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("plaid", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("plaid", "clientIdEnv", "The variable with the Plaid client ID."),
    ("quickbooks", "tokenEnv", "The variable with the QuickBooks token or key."),
    ("quickbooks", "baseUrlEnv", "The variable with another QuickBooks address, such as a local test server."),
    ("quickbooks", "headers", "Extra headers as names and text values. Never put a key here."),
    ("quickbooks", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("quickbooks", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("shippo", "tokenEnv", "The variable with the Shippo token or key."),
    ("shippo", "baseUrlEnv", "The variable with another Shippo address, such as a local test server."),
    ("shippo", "headers", "Extra headers as names and text values. Never put a key here."),
    ("shippo", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("shippo", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("spotify", "tokenEnv", "The variable with the Spotify token or key."),
    ("spotify", "baseUrlEnv", "The variable with another Spotify address, such as a local test server."),
    ("spotify", "headers", "Extra headers as names and text values. Never put a key here."),
    ("spotify", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("spotify", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("ups", "tokenEnv", "The variable with the UPS token or key."),
    ("ups", "baseUrlEnv", "The variable with another UPS address, such as a local test server."),
    ("ups", "headers", "Extra headers as names and text values. Never put a key here."),
    ("ups", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("ups", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("usps", "tokenEnv", "The variable with the USPS token or key."),
    ("usps", "baseUrlEnv", "The variable with another USPS address, such as a local test server."),
    ("usps", "paymentTokenEnv", "The variable with the payment token that a label needs. The default is USPS_PAYMENT_TOKEN."),
    ("usps", "headers", "Extra headers as names and text values. Never put a key here."),
    ("usps", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("usps", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("xero", "tokenEnv", "The variable with the Xero token or key."),
    ("xero", "baseUrlEnv", "The variable with another Xero address, such as a local test server."),
    ("xero", "headers", "Extra headers as names and text values. Never put a key here."),
    ("xero", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("xero", "timeoutMs", "The time limit in milliseconds, up to 300000."),
    ("xero", "tenantEnv", "The variable with the Xero tenant ID."),
    ("zendesk", "tokenEnv", "The variable with the Zendesk token or key."),
    ("zendesk", "baseUrlEnv", "The variable with another Zendesk address, such as a local test server."),
    ("zendesk", "oauthTokenEnv", "The variable with an OAuth access token, used in place of the Basic value."),
    ("zendesk", "headers", "Extra headers as names and text values. Never put a key here."),
    ("zendesk", "maxRetries", "How many more times to try a busy service, from 0 to 10. A repeated request can act twice."),
    ("zendesk", "timeoutMs", "The time limit in milliseconds, up to 300000."),
];

/// Per-function notes. `workers: Some(false)` marks a native-only call in a
/// module that otherwise runs on Cloudflare Workers.
const NOTES: &[Note] = &[
    n("http", "get", "string", "Fetch a URL with GET and return the reply as text.", "get(\"https://example.com/menu.txt\")", None),
    n("http", "post", "string", "Send a POST body and return the reply as text.", "post(\"https://example.com/orders\", \"Tea\")", None),
    n("http", "put", "string", "Send a PUT body and return the reply as text.", "put(\"https://example.com/menu\", \"Tea\")", None),
    n("http", "patch", "string", "Send a PATCH body and return the reply as text.", "patch(\"https://example.com/menu\", \"Tea\")", None),
    n("http", "del", "string", "Send DELETE. JavaScript reserves the word delete.", "del(\"https://example.com/orders/1\")", None),
    n("http", "request", "string", "Send a named method. Choose GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS.", "request(\"HEAD\", \"https://example.com/menu\", \"\")", None),
    n("http", "getFull", "string", "Fetch a URL with GET and return the whole reply as JSON, whatever the status is.", "getFull(\"https://example.com/menu.txt\")", None),
    n("http", "postFull", "string", "Send a POST body and return the whole reply as JSON, whatever the status is.", "postFull(\"https://example.com/orders\", \"Tea\")", None),
    n("http", "requestFull", "string", "Send a named method and return the whole reply as JSON, whatever the status is.", "requestFull(\"PUT\", \"https://example.com/menu\", \"Tea\")", None),
    n("http", "getStream", "string", "Start a GET request and return a value for reading the reply while it arrives.", "getStream(\"https://example.com/news\")", None),
    n("http", "postStream", "string", "POST a string body and return a value for reading the reply while it arrives.", "postStream(\"https://example.com/chat\", \"{}\")", None),
    n("http", "requestStream", "string", "Send a named method and return a value for reading the reply while it arrives.", "requestStream(\"PUT\", \"https://example.com/menu\", \"Tea\")", None),
    n("http", "next", "string", "Wait for more text of an open reply and return all of it that has arrived. Empty text means the reply has ended.", "next(reply)", None),
    n("http", "nextEvent", "string", "Wait for the next message in a reply of server-sent events and return its data. Empty text means the reply has ended.", "nextEvent(reply)", None),
    n("http", "close", "string", "Stop reading an open reply before its end. Returns OK.", "close(reply)", None),
    n("http", "getBytes", "string", "Fetch a URL with GET and return the body as base64.", "getBytes(\"https://example.com/tea.png\")", None),
    n("http", "postBytes", "string", "Send POST bytes written as base64 and return the reply as text.", "postBytes(\"https://example.com/photos\", \"VGVh\")", None),
    n("http", "requestBytes", "string", "Send bytes with a named method and return the whole reply as JSON.", "requestBytes(\"PUT\", \"https://example.com/photos\", \"VGVh\")", None),
    n("http", "postJson", "string", "POST JSON text. Check that the body and the reply are JSON.", "postJson(\"https://example.com/orders\", \"{\\\"item\\\":\\\"Tea\\\"}\")", None),
    n("http", "requestJson", "string", "Send JSON with a named method. Leave json empty for GET.", "requestJson(\"PUT\", \"https://example.com/menu\", \"{\\\"item\\\":\\\"Tea\\\"}\")", None),
    n("http", "postForm", "string", "POST a JSON object of form fields. Spaces and accents are encoded.", "postForm(\"https://example.com/orders\", \"{\\\"item\\\":\\\"Mint tea\\\"}\")", None),
    n("http", "postMultipart", "string", "POST a JSON list of text or file parts.", "postMultipart(\"https://example.com/photos\", \"[{\\\"name\\\":\\\"note\\\",\\\"text\\\":\\\"Tea\\\"}]\")", None),
    n("sql", "query", "string", "Run a statement and return every row as a JSON list of objects.", "query(\"SELECT name FROM drinks\", \"[]\")", None),
    n("sql", "queryOne", "string", "Return the first row as a JSON object. Fail if there is none.", "queryOne(\"SELECT name FROM drinks WHERE id = ?\", [1])", None),
    n("sql", "execute", "string", "Run a change and return how many rows changed, as text.", "execute(\"UPDATE drinks SET price = ?\", [3])", None),
    n("sql", "transaction", "string", "Run a list of statements together. Return how many rows each one changed.", "transaction(`[{\"sql\": \"UPDATE drinks SET stock = stock - 1\"}, {\"sql\": \"INSERT INTO sales VALUES (?)\", \"params\": [\"Tea\"]}]`)", None),
    n("postgres", "query", "string", "Run a statement and return every row as a JSON list of objects.", "query(\"SELECT name FROM drinks\")", None),
    n("postgres", "queryOne", "string", "Return the first row as a JSON object. Fail if there is none.", "queryOne(\"SELECT name FROM drinks WHERE id = $1\", [1])", None),
    n("postgres", "execute", "string", "Run a change and return how many rows changed, as text.", "execute(\"UPDATE drinks SET price = $1\", [3])", None),
    n("mysql", "query", "string", "Run a statement and return every row as a JSON list of objects.", "query(\"SELECT name FROM drinks\")", None),
    n("mysql", "queryOne", "string", "Return the first row as a JSON object. Fail if there is none.", "queryOne(\"SELECT name FROM drinks WHERE id = ?\", [1])", None),
    n("mysql", "execute", "string", "Run a change and return how many rows changed, as text.", "execute(\"UPDATE drinks SET price = ?\", [3])", None),
    n("mysql", "transaction", "string", "Run a list of statements together. All of them take effect or none does.", "transaction(`[{\"sql\": \"UPDATE drinks SET stock = stock - 1\"}, {\"sql\": \"INSERT INTO sales VALUES (?)\", \"params\": [\"Tea\"]}]`)", None),
    n("mongodb", "find", "string", "Return every matching document as a JSON list.", "find(\"drinks\")", None),
    n("mongodb", "findOne", "string", "Return the first matching document as JSON. Fail if there is none.", "findOne(\"drinks\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("mongodb", "findOneAndUpdate", "string", "Change the first match and return the new version.", "findOneAndUpdate(\"drinks\", \"{}\", \"{\\\"$inc\\\":{\\\"sold\\\":1}}\")", None),
    n("mongodb", "findOneAndDelete", "string", "Remove the first match and return it.", "findOneAndDelete(\"drinks\", \"{}\")", None),
    n("mongodb", "insertOne", "string", "Insert one document and return its ID.", "insertOne(\"drinks\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("mongodb", "insertMany", "string", "Insert several documents and return their IDs as a JSON list.", "insertMany(\"drinks\", \"[{\\\"name\\\":\\\"Tea\\\"}]\")", None),
    n("mongodb", "updateOne", "string", "Update the first match and return how many documents changed.", "updateOne(\"drinks\", \"{}\", \"{\\\"$set\\\":{\\\"price\\\":4}}\")", None),
    n("mongodb", "updateMany", "string", "Update every match and return how many documents changed.", "updateMany(\"drinks\", \"{}\", \"{\\\"$inc\\\":{\\\"price\\\":1}}\")", None),
    n("mongodb", "replaceOne", "string", "Replace the first match with a new document and return how many changed.", "replaceOne(\"drinks\", \"{}\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("mongodb", "deleteOne", "string", "Delete the first match and return how many documents were removed.", "deleteOne(\"drinks\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("mongodb", "deleteMany", "string", "Delete every match and return how many documents were removed.", "deleteMany(\"drinks\", \"{\\\"sold\\\":0}\")", None),
    n("mongodb", "countDocuments", "string", "Return how many documents match.", "countDocuments(\"drinks\")", None),
    n("mongodb", "distinct", "string", "Return each different value of one field as a JSON list.", "distinct(\"drinks\", \"name\")", None),
    n("mongodb", "aggregate", "string", "Run a list of steps, such as grouping and adding up. Return a JSON list.", "aggregate(\"drinks\", \"[{\\\"$sort\\\":{\\\"price\\\":1}}]\")", None),
    n("mongodb", "command", "string", "Run any database command and return its whole reply as JSON.", "command(\"{\\\"ping\\\":1}\")", None),
    n("mongodb", "transaction", "string", "Run commands that all succeed or all fail. Return their replies as a JSON list.", "transaction(\"[{\\\"delete\\\":\\\"drinks\\\",\\\"deletes\\\":[]}]\")", None),
    n("redis", "get", "string", "Read the text saved under a key. Fail if there is none.", "get(\"drink\")", None),
    n("redis", "set", "string", "Save text under a key. Replace any older value.", "set(\"drink\", \"Mint tea\")", None),
    n("redis", "del", "string", "Remove a key and return how many keys were removed.", "del(\"drink\")", None),
    n("redis", "exists", "string", "Return 1 if the key has a value and 0 if not.", "exists(\"drink\")", None),
    n("redis", "incr", "string", "Add one to a stored number and return the new value. A Worker needs a Redis address.", "incr(\"visits\")", None),
    n("redis", "command", "string", "Send any Redis command and return its reply. A list comes back as JSON.", "command(\"HSET\", [\"menu\", \"tea\", 3])", None),
    n("redis", "transaction", "string", "Run several commands together and return their replies as a JSON list.", "transaction(\"[[\\\"INCR\\\", \\\"visits\\\"], [\\\"EXPIRE\\\", \\\"visits\\\", 60]]\")", None),
    n("memcached", "get", "string", "Read the text saved under a key. Fail if there is none.", "get(\"drink\")", None),
    n("memcached", "set", "string", "Save text under a key. Replace any older value.", "set(\"drink\", \"Mint tea\")", None),
    n("memcached", "del", "string", "Remove a key and return how many keys were removed.", "del(\"drink\")", None),
    n("memcached", "incr", "string", "Add one to a stored number and return the new value.", "incr(\"visits\")", None),
    n("memcached", "add", "string", "Save text only if the key has no value yet.", "add(\"drink\", \"Mint tea\")", None),
    n("memcached", "replace", "string", "Save text only if the key already has a value.", "replace(\"drink\", \"Hot tea\")", None),
    n("memcached", "append", "string", "Put text after the saved value.", "append(\"list\", \", Cake\")", None),
    n("memcached", "prepend", "string", "Put text before the saved value.", "prepend(\"list\", \"Tea, \")", None),
    n("memcached", "decr", "string", "Take one from a stored number and return the new value. It stops at 0.", "decr(\"cups\")", None),
    n("memcached", "touch", "string", "Give a saved value a new time limit.", "touch(\"drink\", { ttlSeconds: 60 })", None),
    n("memcached", "getAndTouch", "string", "Read a value and give it a new time limit.", "getAndTouch(\"drink\", { ttlSeconds: 60 })", None),
    n("memcached", "getMany", "string", "Read several keys at once as a JSON object. Leave out keys without a value.", "getMany([\"tea\", \"cake\"])", None),
    n("memcached", "gets", "string", "Read a value and its version as a JSON object.", "gets(\"drink\")", None),
    n("memcached", "cas", "string", "Save text only if nobody changed it since gets read this version.", "cas(\"drink\", \"Hot tea\", \"7\")", None),
    n("memcached", "flush", "string", "Forget every value on this server.", "flush()", None),
    n("memcached", "stats", "string", "Read facts about the server as a JSON object, such as how many values it holds.", "stats()", None),
    n("memcached", "getBytes", "string", "Read a saved file, such as a photo, as base64 text.", "getBytes(\"photo\")", None),
    n("memcached", "setBytes", "string", "Save a file that comes as base64 text.", "setBytes(\"photo\", \"/wA=\")", None),
    n("memcached", "command", "string", "Send any Memcached command and return its reply as JSON.", "command(\"mg\", [\"drink\", \"v\", \"t\"])", None),
    n("memcached", "version", "string", "Read the version of the server.", "version()", None),
    n("kafka", "produce", "string", "Send a message to a topic and return OK.", "produce(\"orders\", \"Tea\")", None),
    n("kafka", "produceMany", "string", "Send several messages and return where each one was saved, as a JSON list.", "produceMany(\"orders\", [\"Tea\", \"Pie\"])", None),
    n("kafka", "consume", "string", "Read the text of the messages in a topic as a JSON list.", "consume(\"orders\", { group: \"kitchen\" })", None),
    n("kafka", "readMessages", "string", "Read messages with their place, key, time and headers as a JSON list.", "readMessages(\"orders\", { limit: 10 })", None),
    n("kafka", "listTopics", "string", "Read the name of every topic as a JSON list.", "listTopics()", None),
    n("kafka", "describeTopic", "string", "Read the first and next offset of each partition as a JSON list.", "describeTopic(\"orders\")", None),
    n("kafka", "createTopic", "string", "Create a topic and return OK.", "createTopic(\"orders\", { partitions: 3 })", None),
    n("kafka", "deleteTopic", "string", "Delete a topic and all its messages.", "deleteTopic(\"orders\")", None),
    n("kafka", "setPartitions", "string", "Give a topic more partitions.", "setPartitions(\"orders\", 6)", None),
    n("kafka", "getSettings", "string", "Read the settings of a topic as a JSON object.", "getSettings(\"orders\")", None),
    n("kafka", "setSetting", "string", "Change one setting of a topic. An empty value goes back to the usual one.", "setSetting(\"orders\", \"retention.ms\", \"86400000\")", None),
    n("kafka", "listGroups", "string", "Read the name of every group as a JSON list.", "listGroups()", None),
    n("kafka", "getOffsets", "string", "Read the place of a group in each topic as a JSON list.", "getOffsets(\"kitchen\")", None),
    n("kafka", "saveOffset", "string", "Move a group to another place in a topic.", "saveOffset(\"kitchen\", \"orders\", \"0\")", None),
    n("kafka", "deleteGroup", "string", "Forget a group and its places.", "deleteGroup(\"kitchen\")", None),
    n("kafka", "command", "string", "Send any Kafka request and return its whole reply as JSON.", "command(\"DescribeCluster\", \"{}\")", None),
    n("rabbitmq", "publish", "string", "Send a message to a queue and return OK.", "publish(\"orders\", \"Tea\")", None),
    n("rabbitmq", "publishTo", "string", "Send a message to an exchange, which passes it on to its queues.", "publishTo(\"menu\", \"drinks\", \"Tea\")", None),
    n("rabbitmq", "publishMany", "string", "Send several messages to a queue and return OK.", "publishMany(\"orders\", [\"Tea\", \"Pie\"])", None),
    n("rabbitmq", "get", "string", "Read one waiting message and remove it from the queue.", "get(\"orders\")", None),
    n("rabbitmq", "getMessages", "string", "Read messages with their details as a JSON list and remove them.", "getMessages(\"orders\", { limit: 10 })", None),
    n("rabbitmq", "readMessages", "string", "Read messages with their details as a JSON list and leave them in the queue.", "readMessages(\"orders\")", None),
    n("rabbitmq", "take", "string", "Read one message as JSON and keep it until ack, reject or requeue.", "take(\"orders\")", None),
    n("rabbitmq", "ack", "string", "Remove a message from take, because its work is done.", "ack(\"1\")", None),
    n("rabbitmq", "reject", "string", "Give up on a message from take. RabbitMQ drops it or sends it to its dead letter exchange.", "reject(\"1\")", None),
    n("rabbitmq", "requeue", "string", "Put a message from take back in the queue.", "requeue(\"1\")", None),
    n("rabbitmq", "ask", "string", "Send a question to a queue and wait for the answer.", "ask(\"prices\", \"Tea\", { waitMs: 2000 })", None),
    n("rabbitmq", "createQueue", "string", "Create a queue that survives a restart.", "createQueue(\"orders\")", None),
    n("rabbitmq", "describeQueue", "string", "Count the messages and readers of a queue, as JSON.", "describeQueue(\"orders\")", None),
    n("rabbitmq", "emptyQueue", "string", "Remove every waiting message from a queue.", "emptyQueue(\"orders\")", None),
    n("rabbitmq", "deleteQueue", "string", "Delete a queue and its messages.", "deleteQueue(\"orders\")", None),
    n("rabbitmq", "createExchange", "string", "Create an exchange, such as a fanout one that copies messages to every queue.", "createExchange(\"menu\", \"fanout\")", None),
    n("rabbitmq", "deleteExchange", "string", "Delete an exchange.", "deleteExchange(\"menu\")", None),
    n("rabbitmq", "bindQueue", "string", "Send messages of an exchange with this key to a queue.", "bindQueue(\"orders\", \"menu\", \"drinks\")", None),
    n("rabbitmq", "unbindQueue", "string", "Stop sending messages of an exchange to a queue.", "unbindQueue(\"orders\", \"menu\", \"drinks\")", None),
    n("rabbitmq", "command", "string", "Send any RabbitMQ command and return its answer as JSON.", "command(\"queue.delete\", \"{\\\"queue\\\":\\\"orders\\\",\\\"ifEmpty\\\":true}\")", None),
    n("rabbitmq", "commands", "string", "Send several commands in one channel and return every answer as a JSON list.", "commands(\"[[\\\"tx.select\\\",{}],[\\\"tx.commit\\\",{}]]\")", None),
    n("rabbitmq", "listQueues", "string", "Read every queue from the management API as a JSON list.", "listQueues()", None),
    n("rabbitmq", "request", "string", "Call any path of the management API and return the reply as text.", "request(\"GET\", \"/api/overview\", \"\")", None),
    n("rabbitmq", "requestBytes", "string", "Call any path of the management API and return a file as base64.", "requestBytes(\"GET\", \"/api/definitions\", \"\")", None),
    n("sqs", "send", "string", "Send a message to SQS and return the reply.", "send(\"https://sqs.example/queue\", \"Tea\")", None),
    n("sqs", "receive", "string", "Read waiting messages from a queue.", "receive(\"https://sqs.example/queue\")", None),
    n("sqs", "delete", "string", "Delete a received message with its receipt handle.", "delete(\"https://sqs.example/queue\", \"receipt\")", None),
    n("sqs", "run", "string", "Run any SQS action with a JSON object and return the reply.", "run(\"CreateQueue\", \"{\\\"QueueName\\\":\\\"orders\\\"}\")", None),
    n("aws", "s3Get", "string", "Read a text file from S3. Fail if there is none.", "s3Get(\"cafe\", \"menu.txt\")", None),
    n("aws", "s3Put", "string", "Save text in S3. Replace an older file with the same key.", "s3Put(\"cafe\", \"menu.txt\", \"Tea\")", None),
    n("aws", "s3Delete", "string", "Delete an S3 object. Succeed even if it was already gone.", "s3Delete(\"cafe\", \"menu.txt\")", None),
    n("aws", "sqsSend", "string", "Send a message to SQS and return the message ID.", "sqsSend(\"https://sqs.example/queue\", \"Tea\")", None),
    n("aws", "getSecret", "string", "Read the current value of an AWS secret.", "getSecret(\"cafe/menu-token\")", None),
    n("aws", "request", "string", "Call any AWS service with a signed request and return the reply as text.", "request(\"GET\", \"https://sts.REGION.amazonaws.com/?Action=GetCallerIdentity&Version=2011-06-15\", \"\")", None),
    n("aws", "requestBytes", "string", "Call any AWS service with a signed request and return a file as base64.", "requestBytes(\"GET\", \"https://s3.REGION.amazonaws.com/cafe/menu.pdf\", \"\")", None),
    n("gcp", "storageGet", "string", "Read a text object from Cloud Storage. Fail if there is none.", "storageGet(\"cafe\", \"menu.txt\")", None),
    n("gcp", "storagePut", "string", "Save text in Cloud Storage. Replace an older object with the same name.", "storagePut(\"cafe\", \"menu.txt\", \"Tea\")", None),
    n("gcp", "storageDelete", "string", "Delete a Cloud Storage object. Fail if there is none.", "storageDelete(\"cafe\", \"menu.txt\")", None),
    n("gcp", "pubsubPublish", "string", "Publish a message and return its ID.", "pubsubPublish(\"orders\", \"Tea\")", None),
    n("gcp", "getSecret", "string", "Read the latest value of a Google Cloud secret.", "getSecret(\"menu-token\")", None),
    n("gcp", "request", "string", "Call any Google Cloud service with your sign-in and return the reply as text.", "request(\"GET\", \"https://pubsub.googleapis.com/v1/projects/PROJECT/topics\", \"\")", None),
    n("gcp", "requestBytes", "string", "Call any Google Cloud service with your sign-in and return a file as base64.", "requestBytes(\"GET\", \"https://storage.googleapis.com/storage/v1/b/cafe/o/menu.pdf?alt=media\", \"\")", None),
    n("azure", "blobGet", "string", "Read a text blob. Fail if there is none.", "blobGet(\"cafe\", \"menu.txt\")", None),
    n("azure", "blobPut", "string", "Save a text blob. Replace an older file with the same name.", "blobPut(\"cafe\", \"menu.txt\", \"Tea\")", None),
    n("azure", "blobDelete", "string", "Delete a blob. Fail if there is none.", "blobDelete(\"cafe\", \"menu.txt\")", None),
    n("azure", "queueSend", "string", "Send a queue message and return its ID.", "queueSend(\"orders\", \"Tea\")", None),
    n("azure", "getSecret", "string", "Read the current value of a Key Vault secret.", "getSecret(\"menu-token\")", None),
    n("azure", "request", "string", "Call any Azure service with your sign-in and return the reply as text.", "request(\"GET\", \"https://management.azure.com/subscriptions?api-version=2022-12-01\", \"\")", None),
    n("azure", "requestBytes", "string", "Call any Azure service with your sign-in and return a file as base64.", "requestBytes(\"GET\", \"https://cafemenu.blob.core.windows.net/cafe/menu.pdf\", \"\")", None),
    n("digitalocean", "spacesGet", "string", "Read a text file from Spaces. Fail if there is none.", "spacesGet(\"cafe\", \"menu.txt\")", None),
    n("digitalocean", "spacesPut", "string", "Save text in Spaces. Replace an older file with the same key.", "spacesPut(\"cafe\", \"menu.txt\", \"Tea\")", None),
    n("digitalocean", "spacesDelete", "string", "Delete a Spaces object. Succeed even if it was already gone.", "spacesDelete(\"cafe\", \"menu.txt\")", None),
    n("digitalocean", "spacesRequest", "string", "Send any method and path to Spaces and return the reply as text. The path starts with the bucket.", "spacesRequest(\"GET\", \"/cafe-menu?list-type=2\", \"\")", None),
    n("digitalocean", "spacesRequestBytes", "string", "Send any method and path to Spaces and return a file as base64.", "spacesRequestBytes(\"GET\", \"/cafe-menu/menu.pdf\", \"\")", None),
    n("digitalocean", "apiGet", "string", "Call the DigitalOcean API with GET and return the reply as text.", "apiGet(\"/v2/account\")", None),
    n("digitalocean", "apiPost", "string", "Call the DigitalOcean API with POST. Return OK if the reply is empty.", "apiPost(\"/v2/tags\", \"{\\\"name\\\":\\\"cafe\\\"}\")", None),
    n("digitalocean", "apiDelete", "string", "Call the DigitalOcean API with DELETE. Return OK if the reply is empty.", "apiDelete(\"/v2/tags/cafe\")", None),
    n("digitalocean", "request", "string", "Call any path of DigitalOcean with your token and return the reply as text.", "request(\"GET\", \"/v2/droplets\", \"\")", None),
    n("digitalocean", "requestBytes", "string", "Call any path of DigitalOcean with your token and return a file as base64.", "requestBytes(\"GET\", \"/v2/kubernetes/clusters/id/kubeconfig\", \"\")", None),
    n("cloudflare", "r2Get", "string", "Read a text file from R2. Fail if there is none.", "r2Get(\"menu.txt\")", None),
    n("cloudflare", "r2Put", "string", "Save text in R2. Replace an older file with the same key.", "r2Put(\"menu.txt\", \"Tea\")", None),
    n("cloudflare", "r2Delete", "string", "Delete an R2 object. Succeed even if it was already gone.", "r2Delete(\"menu.txt\")", None),
    n("cloudflare", "kvGet", "string", "Read text from Workers KV. Fail if there is none.", "kvGet(\"drink\")", None),
    n("cloudflare", "kvPut", "string", "Save text in Workers KV. Replace any older value.", "kvPut(\"drink\", \"Mint tea\")", None),
    n("cloudflare", "kvDelete", "string", "Delete a KV key. Succeed even if nothing was saved.", "kvDelete(\"drink\")", None),
    n("cloudflare", "apiGet", "string", "Call the Cloudflare API with GET and return the reply as text.", "apiGet(\"/user\")", None),
    n("cloudflare", "apiPost", "string", "Call the Cloudflare API with POST. Return OK if the reply is empty.", "apiPost(\"/zones\", \"{\\\"name\\\":\\\"cafe.example\\\"}\")", None),
    n("cloudflare", "request", "string", "Call any path of Cloudflare with your token and return the reply as text.", "request(\"GET\", \"/zones\", \"\")", None),
    n("cloudflare", "requestBytes", "string", "Call any path of Cloudflare with your token and return a file as base64.", "requestBytes(\"GET\", \"/accounts/ACCOUNT/images/v1/tea/blob\", \"\")", None),
    n("bunny", "getFile", "string", "Read a text file from Bunny Storage. Fail if there is none.", "getFile(\"menu.txt\")", None),
    n("bunny", "putFile", "string", "Save a text file. Replace an older file and create missing folders.", "putFile(\"menu.txt\", \"Tea\")", None),
    n("bunny", "deleteFile", "string", "Delete a file. If the path is a folder, delete everything in it.", "deleteFile(\"menu.txt\")", None),
    n("bunny", "listFiles", "string", "List a folder as JSON with the name and type of each entry.", "listFiles(\"/\")", None),
    n("bunny", "purgeCache", "string", "Drop saved copies of one web address from the CDN.", "purgeCache(\"https://example.com/menu.txt\")", None),
    n("bunny", "request", "string", "Call any path of bunny.net with your token and return the reply as text.", "request(\"GET\", \"/pullzone\", \"\")", None),
    n("bunny", "requestBytes", "string", "Call any path of bunny.net with your token and return a file as base64.", "requestBytes(\"GET\", \"/videolibrary\", \"\")", None),
    n("dropbox", "download", "string", "Read a text file from Dropbox. Fail if there is none.", "download(\"/menu.txt\")", None),
    n("dropbox", "upload", "string", "Save a text file. Replace an older file and create missing folders.", "upload(\"/menu.txt\", \"Tea\")", None),
    n("dropbox", "deleteFile", "string", "Delete a file. If the path is a folder, delete everything in it.", "deleteFile(\"/menu.txt\")", None),
    n("dropbox", "listFolder", "string", "List a folder as JSON with the name, path and type of each entry.", "listFolder(\"/\")", None),
    n("dropbox", "request", "string", "Call any path of Dropbox with your token and return the reply as text.", "request(\"POST\", \"/2/sharing/create_shared_link_with_settings\", \"{\\\"path\\\":\\\"/menu.txt\\\"}\")", None),
    n("dropbox", "requestBytes", "string", "Call any path of Dropbox with your token and return a file as base64.", "requestBytes(\"POST\", \"/2/files/download\", \"{\\\"path\\\":\\\"/menu.pdf\\\"}\")", None),
    n("gdrive", "download", "string", "Read a text file from Google Drive by ID.", "download(\"file-id\")", None),
    n("gdrive", "upload", "string", "Create a text file in the top folder and return its ID.", "upload(\"menu.txt\", \"Tea\")", None),
    n("gdrive", "deleteFile", "string", "Delete a file permanently. A folder ID deletes the files in it too.", "deleteFile(\"file-id\")", None),
    n("gdrive", "listFiles", "string", "Find files and return JSON with the id, name and mimeType of each.", "listFiles(\"name = 'menu.txt'\")", None),
    n("gdrive", "request", "string", "Call any path of Google Drive with your token and return the reply as text.", "request(\"GET\", \"/drive/v3/about?fields=user\", \"\")", None),
    n("gdrive", "requestBytes", "string", "Call any path of Google Drive with your token and return a file as base64.", "requestBytes(\"GET\", \"/drive/v3/files/file-id?alt=media\", \"\")", None),
    n("gmail", "listMessages", "string", "List messages that match a search.", "listMessages(\"tea\")", None),
    n("gmail", "listThreads", "string", "List threads that match a search.", "listThreads(\"tea\")", None),
    n("gmail", "getMessage", "string", "Read one message, including its text.", "getMessage(\"msg-1\")", None),
    n("gmail", "getAttachment", "string", "Read one attachment as JSON with its bytes.", "getAttachment(\"msg-1\", \"att-1\")", None),
    n("gmail", "listDrafts", "string", "List saved drafts.", "listDrafts()", None),
    n("gmail", "createDraft", "string", "Save a draft from JSON with to, subject and body.", "createDraft(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("gmail", "updateDraft", "string", "Replace a saved draft.", "updateDraft(\"draft-1\", \"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("gmail", "deleteDraft", "string", "Delete a saved draft.", "deleteDraft(\"draft-1\")", None),
    n("gmail", "send", "string", "Send a message. JSON can include a reply, a forward or attachments.", "send(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("gmail", "sendDraft", "string", "Send a saved draft.", "sendDraft(\"draft-1\")", None),
    n("gmail", "listLabels", "string", "List labels or folders.", "listLabels()", None),
    n("gmail", "createLabel", "string", "Create a label or folder.", "createLabel(\"Orders\")", None),
    n("gmail", "deleteLabel", "string", "Delete a label or folder.", "deleteLabel(\"label-1\")", None),
    n("gmail", "addLabel", "string", "Add a label or folder to a message.", "addLabel(\"msg-1\", \"label-1\")", None),
    n("gmail", "removeLabel", "string", "Remove a label or folder from a message.", "removeLabel(\"msg-1\", \"label-1\")", None),
    n("gmail", "markRead", "string", "Mark a message as read.", "markRead(\"msg-1\")", None),
    n("gmail", "markUnread", "string", "Mark a message as unread.", "markUnread(\"msg-1\")", None),
    n("gmail", "archive", "string", "Archive a message.", "archive(\"msg-1\")", None),
    n("gmail", "trash", "string", "Move a message to trash.", "trash(\"msg-1\")", None),
    n("gmail", "deleteMessage", "string", "Delete a message.", "deleteMessage(\"msg-1\")", None),
    n("gmail", "request", "string", "Call any path of Gmail with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("gmail", "requestBytes", "string", "Call any path of Gmail with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("gdocs", "getDocument", "string", "Read a document by ID.", "getDocument(\"doc-1\")", None),
    n("gdocs", "createDocument", "string", "Create a document from JSON.", "createDocument(\"{\\\"title\\\":\\\"Menu\\\"}\")", None),
    n("gdocs", "updateDocument", "string", "Update a document from JSON.", "updateDocument(\"doc-1\", \"{\\\"title\\\":\\\"Menu\\\"}\")", None),
    n("gdocs", "request", "string", "Call any path of Google Docs with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("gdocs", "requestBytes", "string", "Call any path of Google Docs with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("gsheets", "getSpreadsheet", "string", "Read a spreadsheet by ID.", "getSpreadsheet(\"sheet-1\")", None),
    n("gsheets", "getValues", "string", "Read cells from a named range.", "getValues(\"sheet-1\", \"A1:B2\")", None),
    n("gsheets", "updateValues", "string", "Write cells in a named range.", "updateValues(\"sheet-1\", \"A1:B2\", \"[[\\\"Tea\\\",\\\"3\\\"]]\")", None),
    n("gsheets", "createSpreadsheet", "string", "Create a spreadsheet from JSON.", "createSpreadsheet(\"{\\\"title\\\":\\\"Prices\\\"}\")", None),
    n("gsheets", "request", "string", "Call any path of Google Sheets with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("gsheets", "requestBytes", "string", "Call any path of Google Sheets with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("gslides", "getPresentation", "string", "Read a slide deck by ID.", "getPresentation(\"deck-1\")", None),
    n("gslides", "createPresentation", "string", "Create a slide deck from JSON.", "createPresentation(\"{\\\"title\\\":\\\"Specials\\\"}\")", None),
    n("gslides", "updatePresentation", "string", "Update a slide deck from JSON.", "updatePresentation(\"deck-1\", \"{\\\"title\\\":\\\"Specials\\\"}\")", None),
    n("gslides", "request", "string", "Call any path of Google Slides with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("gslides", "requestBytes", "string", "Call any path of Google Slides with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("gcalendar", "listEvents", "string", "List events that match a search.", "listEvents(\"today\")", None),
    n("gcalendar", "getEvent", "string", "Read one event by ID.", "getEvent(\"event-1\")", None),
    n("gcalendar", "createEvent", "string", "Create an event from JSON.", "createEvent(\"{\\\"title\\\":\\\"Tasting\\\"}\")", None),
    n("gcalendar", "updateEvent", "string", "Update an event from JSON.", "updateEvent(\"event-1\", \"{\\\"title\\\":\\\"Tasting\\\"}\")", None),
    n("gcalendar", "deleteEvent", "string", "Delete an event.", "deleteEvent(\"event-1\")", None),
    n("gcalendar", "request", "string", "Call any path of Google Calendar with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("gcalendar", "requestBytes", "string", "Call any path of Google Calendar with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("gcontacts", "listContacts", "string", "Find contacts by name, or list them when the text is empty.", "listContacts(\"Sam\")", None),
    n("gcontacts", "getContact", "string", "Read one contact by ID.", "getContact(\"contact-1\")", None),
    n("gcontacts", "createContact", "string", "Create a contact from JSON.", "createContact(\"{\\\"name\\\":\\\"Sam\\\"}\")", None),
    n("gcontacts", "updateContact", "string", "Update a contact from JSON.", "updateContact(\"contact-1\", \"{\\\"name\\\":\\\"Sam\\\"}\")", None),
    n("gcontacts", "deleteContact", "string", "Delete a contact.", "deleteContact(\"contact-1\")", None),
    n("gcontacts", "request", "string", "Call any path of Google Contacts with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("gcontacts", "requestBytes", "string", "Call any path of Google Contacts with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("outlook", "listMessages", "string", "List messages that match a search.", "listMessages(\"tea\")", None),
    n("outlook", "listThreads", "string", "List threads that match a search.", "listThreads(\"tea\")", None),
    n("outlook", "getMessage", "string", "Read one message, including its text.", "getMessage(\"msg-1\")", None),
    n("outlook", "getAttachment", "string", "Read one attachment as JSON with its bytes.", "getAttachment(\"msg-1\", \"att-1\")", None),
    n("outlook", "listDrafts", "string", "List saved drafts.", "listDrafts()", None),
    n("outlook", "createDraft", "string", "Save a draft from JSON with to, subject and body.", "createDraft(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("outlook", "updateDraft", "string", "Replace a saved draft.", "updateDraft(\"draft-1\", \"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("outlook", "deleteDraft", "string", "Delete a saved draft.", "deleteDraft(\"draft-1\")", None),
    n("outlook", "send", "string", "Send a message. JSON can include a reply, a forward or attachments.", "send(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("outlook", "sendDraft", "string", "Send a saved draft.", "sendDraft(\"draft-1\")", None),
    n("outlook", "listLabels", "string", "List labels or folders.", "listLabels()", None),
    n("outlook", "createLabel", "string", "Create a label or folder.", "createLabel(\"Orders\")", None),
    n("outlook", "deleteLabel", "string", "Delete a label or folder.", "deleteLabel(\"label-1\")", None),
    n("outlook", "addLabel", "string", "Add a label or folder to a message.", "addLabel(\"msg-1\", \"label-1\")", None),
    n("outlook", "removeLabel", "string", "Remove a label or folder from a message.", "removeLabel(\"msg-1\", \"label-1\")", None),
    n("outlook", "markRead", "string", "Mark a message as read.", "markRead(\"msg-1\")", None),
    n("outlook", "markUnread", "string", "Mark a message as unread.", "markUnread(\"msg-1\")", None),
    n("outlook", "archive", "string", "Archive a message.", "archive(\"msg-1\")", None),
    n("outlook", "trash", "string", "Move a message to trash.", "trash(\"msg-1\")", None),
    n("outlook", "deleteMessage", "string", "Delete a message.", "deleteMessage(\"msg-1\")", None),
    n("outlook", "request", "string", "Call any path of Outlook with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("outlook", "requestBytes", "string", "Call any path of Outlook with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("onedrive", "listFiles", "string", "Find files by name, or list the top folder when the text is empty.", "listFiles(\"menu\")", None),
    n("onedrive", "download", "string", "Read a text file by its ID.", "download(\"01MENU\")", None),
    n("onedrive", "upload", "string", "Save a file. Replace an older file with the same name.", "upload(\"menu.txt\", \"Tea\")", None),
    n("onedrive", "deleteFile", "string", "Delete a file by its ID.", "deleteFile(\"01MENU\")", None),
    n("onedrive", "request", "string", "Call any path of OneDrive with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("onedrive", "requestBytes", "string", "Call any path of OneDrive with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("teams", "listTeams", "string", "List teams the account can see.", "listTeams()", None),
    n("teams", "listChannels", "string", "List channels in a team.", "listChannels(\"team-1\")", None),
    n("teams", "listMessages", "string", "List messages in a channel.", "listMessages(\"team-1\", \"channel-1\")", None),
    n("teams", "sendMessage", "string", "Send a message to a channel.", "sendMessage(\"team-1\", \"channel-1\", \"{\\\"text\\\":\\\"Tea\\\"}\")", None),
    n("teams", "request", "string", "Call any path of Microsoft Teams with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("teams", "requestBytes", "string", "Call any path of Microsoft Teams with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("mscalendar", "listEvents", "string", "List events with these words in the title.", "listEvents(\"tasting\")", None),
    n("mscalendar", "getEvent", "string", "Read one event by ID.", "getEvent(\"event-1\")", None),
    n("mscalendar", "createEvent", "string", "Create an event from JSON.", "createEvent(\"{\\\"subject\\\":\\\"Tasting\\\"}\")", None),
    n("mscalendar", "updateEvent", "string", "Update an event from JSON.", "updateEvent(\"event-1\", \"{\\\"subject\\\":\\\"Tasting\\\"}\")", None),
    n("mscalendar", "deleteEvent", "string", "Delete an event.", "deleteEvent(\"event-1\")", None),
    n("mscalendar", "request", "string", "Call any path of Microsoft Calendar with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("mscalendar", "requestBytes", "string", "Call any path of Microsoft Calendar with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("imap", "listMessages", "string", "List messages that match a search.", "listMessages(\"tea\")", Some(true)),
    n("imap", "listThreads", "string", "List messages that match a search, grouped by conversation if the server can.", "listThreads(\"tea\")", Some(true)),
    n("imap", "getMessage", "string", "Read one message, including its text.", "getMessage(\"12\")", Some(true)),
    n("imap", "listAttachments", "string", "List the files in a message as JSON.", "listAttachments(\"12\")", Some(true)),
    n("imap", "getAttachment", "string", "Read one attachment as base64.", "getAttachment(\"12\", \"2\")", Some(true)),
    n("imap", "listDrafts", "string", "List saved drafts.", "listDrafts()", Some(true)),
    n("imap", "createDraft", "string", "Save a draft from JSON with to, subject and body.", "createDraft(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", Some(true)),
    n("imap", "updateDraft", "string", "Replace a saved draft.", "updateDraft(\"3\", \"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", Some(true)),
    n("imap", "deleteDraft", "string", "Delete a saved draft.", "deleteDraft(\"3\")", Some(true)),
    n("imap", "send", "string", "Save a message in Sent. Use blasto:smtp to deliver it.", "send(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", Some(true)),
    n("imap", "sendDraft", "string", "Move a draft to Sent. Use blasto:smtp to deliver it.", "sendDraft(\"3\")", Some(true)),
    n("imap", "listLabels", "string", "List folders.", "listLabels()", Some(true)),
    n("imap", "createLabel", "string", "Create a folder.", "createLabel(\"Orders\")", Some(true)),
    n("imap", "renameLabel", "string", "Rename a folder.", "renameLabel(\"Orders\", \"Old orders\")", Some(true)),
    n("imap", "deleteLabel", "string", "Delete a folder.", "deleteLabel(\"Orders\")", Some(true)),
    n("imap", "addLabel", "string", "Move a message to a folder.", "addLabel(\"12\", \"Orders\")", Some(true)),
    n("imap", "removeLabel", "string", "Move a message to Trash.", "removeLabel(\"12\", \"Orders\")", Some(true)),
    n("imap", "copyMessage", "string", "Copy a message to a folder.", "copyMessage(\"12\", \"Orders\")", Some(true)),
    n("imap", "markRead", "string", "Mark a message as read.", "markRead(\"12\")", Some(true)),
    n("imap", "markUnread", "string", "Mark a message as unread.", "markUnread(\"12\")", Some(true)),
    n("imap", "addFlag", "string", "Add a mark, such as a star.", "addFlag(\"12\", \"\\\\Flagged\")", Some(true)),
    n("imap", "removeFlag", "string", "Take a mark away.", "removeFlag(\"12\", \"\\\\Flagged\")", Some(true)),
    n("imap", "archive", "string", "Archive a message.", "archive(\"12\")", Some(true)),
    n("imap", "trash", "string", "Move a message to trash.", "trash(\"12\")", Some(true)),
    n("imap", "deleteMessage", "string", "Delete a message.", "deleteMessage(\"12\")", Some(true)),
    n("imap", "command", "string", "Send any IMAP command and read the whole reply.", "command(\"SEARCH SUBJECT ?\", [\"tea\"])", Some(true)),
    n("smtp", "send", "string", "Send a message. JSON needs to, subject and body.", "send(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("smtp", "reply", "string", "Send a reply. JSON also needs inReplyTo.", "reply(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\",\\\"inReplyTo\\\":\\\"msg-1\\\"}\")", None),
    n("smtp", "forward", "string", "Forward a message. JSON needs to, subject and body.", "forward(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("fastmail", "listMessages", "string", "List messages that match a search.", "listMessages(\"tea\")", None),
    n("fastmail", "listThreads", "string", "List threads that match a search.", "listThreads(\"tea\")", None),
    n("fastmail", "getMessage", "string", "Read one message, including its text.", "getMessage(\"msg-1\")", None),
    n("fastmail", "getAttachment", "string", "Read one attachment as JSON with its bytes.", "getAttachment(\"msg-1\", \"att-1\")", None),
    n("fastmail", "listDrafts", "string", "List saved drafts.", "listDrafts()", None),
    n("fastmail", "createDraft", "string", "Save a draft from JSON with to, subject and body.", "createDraft(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("fastmail", "updateDraft", "string", "Replace a saved draft.", "updateDraft(\"draft-1\", \"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("fastmail", "deleteDraft", "string", "Delete a saved draft.", "deleteDraft(\"draft-1\")", None),
    n("fastmail", "send", "string", "Send a message. JSON can include a reply, a forward or attachments.", "send(\"{\\\"to\\\":\\\"a@b.c\\\",\\\"subject\\\":\\\"Hi\\\",\\\"body\\\":\\\"Tea\\\"}\")", None),
    n("fastmail", "sendDraft", "string", "Send a saved draft.", "sendDraft(\"draft-1\")", None),
    n("fastmail", "listLabels", "string", "List labels or folders.", "listLabels()", None),
    n("fastmail", "createLabel", "string", "Create a label or folder.", "createLabel(\"Orders\")", None),
    n("fastmail", "deleteLabel", "string", "Delete a label or folder.", "deleteLabel(\"label-1\")", None),
    n("fastmail", "addLabel", "string", "Add a label or folder to a message.", "addLabel(\"msg-1\", \"label-1\")", None),
    n("fastmail", "removeLabel", "string", "Remove a label or folder from a message.", "removeLabel(\"msg-1\", \"label-1\")", None),
    n("fastmail", "markRead", "string", "Mark a message as read.", "markRead(\"msg-1\")", None),
    n("fastmail", "markUnread", "string", "Mark a message as unread.", "markUnread(\"msg-1\")", None),
    n("fastmail", "archive", "string", "Archive a message.", "archive(\"msg-1\")", None),
    n("fastmail", "trash", "string", "Move a message to trash.", "trash(\"msg-1\")", None),
    n("fastmail", "deleteMessage", "string", "Delete a message.", "deleteMessage(\"msg-1\")", None),
    n("fastmail", "run", "string", "Run any Fastmail method with fields from JSON.", "run(\"Mailbox/get\", \"{\\\"ids\\\":null}\")", None),
    n("fastmail", "request", "string", "Call any path of Fastmail with your token and return the reply as text.", "request(\"GET\", \"/jmap/session\", \"\")", None),
    n("fastmail", "requestBytes", "string", "Call any path of Fastmail with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("shopify", "listProducts", "string", "List products that match a search.", "listProducts(\"tea\")", None),
    n("shopify", "getProduct", "string", "Read one product by ID.", "getProduct(\"prod-1\")", None),
    n("shopify", "createProduct", "string", "Create a product from JSON.", "createProduct(\"{\\\"title\\\":\\\"Tea\\\"}\")", None),
    n("shopify", "updateProduct", "string", "Update a product from JSON.", "updateProduct(\"prod-1\", \"{\\\"title\\\":\\\"Tea\\\"}\")", None),
    n("shopify", "deleteProduct", "string", "Delete a product.", "deleteProduct(\"prod-1\")", None),
    n("shopify", "listOrders", "string", "List orders that match a search.", "listOrders(\"open\")", None),
    n("shopify", "getOrder", "string", "Read one order by ID.", "getOrder(\"order-1\")", None),
    n("shopify", "request", "string", "Call any path of Shopify with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("shopify", "requestBytes", "string", "Call any path of Shopify with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("woocommerce", "listProducts", "string", "List products that match a search.", "listProducts(\"tea\")", None),
    n("woocommerce", "getProduct", "string", "Read one product by ID.", "getProduct(\"prod-1\")", None),
    n("woocommerce", "createProduct", "string", "Create a product from JSON.", "createProduct(\"{\\\"title\\\":\\\"Tea\\\"}\")", None),
    n("woocommerce", "updateProduct", "string", "Update a product from JSON.", "updateProduct(\"prod-1\", \"{\\\"title\\\":\\\"Tea\\\"}\")", None),
    n("woocommerce", "deleteProduct", "string", "Delete a product.", "deleteProduct(\"prod-1\")", None),
    n("woocommerce", "listOrders", "string", "List orders that match a search.", "listOrders(\"open\")", None),
    n("woocommerce", "getOrder", "string", "Read one order by ID.", "getOrder(\"order-1\")", None),
    n("woocommerce", "request", "string", "Call any path of WooCommerce with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("woocommerce", "requestBytes", "string", "Call any path of WooCommerce with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("square", "listPayments", "string", "List payments that match the fields.", "listPayments(\"limit=10\")", None),
    n("square", "getPayment", "string", "Read one payment by ID.", "getPayment(\"pay-1\")", None),
    n("square", "listCustomers", "string", "List customers that match the fields.", "listCustomers(\"limit=10\")", None),
    n("square", "createCustomer", "string", "Create a customer from JSON.", "createCustomer(\"{\\\"given_name\\\":\\\"Sam\\\"}\")", None),
    n("square", "listCatalog", "string", "List catalog items.", "listCatalog(\"\")", None),
    n("square", "request", "string", "Call any path of Square with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("square", "requestBytes", "string", "Call any path of Square with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("paypal", "createOrder", "string", "Create an order from JSON.", "createOrder(\"{\\\"intent\\\":\\\"CAPTURE\\\",\\\"purchase_units\\\":[{\\\"amount\\\":{\\\"currency_code\\\":\\\"USD\\\",\\\"value\\\":\\\"3.00\\\"}}]}\")", None),
    n("paypal", "getOrder", "string", "Read one order by ID.", "getOrder(\"order-1\")", None),
    n("paypal", "captureOrder", "string", "Capture payment for an order.", "captureOrder(\"order-1\")", None),
    n("paypal", "request", "string", "Call any path of PayPal with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("paypal", "requestBytes", "string", "Call any path of PayPal with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("amazon", "listOrders", "string", "List orders. Name a start time in the fields.", "listOrders(\"createdAfter=2026-12-01T00:00:00Z\")", None),
    n("amazon", "getOrder", "string", "Read one order by ID.", "getOrder(\"order-1\")", None),
    n("amazon", "listCatalog", "string", "Find catalog items by words.", "listCatalog(\"green tea\")", None),
    n("amazon", "getCatalogItem", "string", "Read one catalog item by its Amazon ID.", "getCatalogItem(\"B000000000\")", None),
    n("amazon", "request", "string", "Call any path of Amazon Selling Partner with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("amazon", "requestBytes", "string", "Call any path of Amazon Selling Partner with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("x", "searchPosts", "string", "Search posts.", "searchPosts(\"tea\")", None),
    n("x", "getPost", "string", "Read one post by ID.", "getPost(\"post-1\")", None),
    n("x", "createPost", "string", "Publish a post from JSON.", "createPost(\"{\\\"text\\\":\\\"Tea today\\\"}\")", None),
    n("x", "deletePost", "string", "Delete a post.", "deletePost(\"post-1\")", None),
    n("x", "getUser", "string", "Read the signed-in user or a named user.", "getUser(\"me\")", None),
    n("x", "request", "string", "Call any path of X with your token and return the reply as text.", "request(\"GET\", \"/2/users/me\", \"\")", None),
    n("x", "requestBytes", "string", "Call any path of X with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("meta", "listPosts", "string", "List posts on a page.", "listPosts(\"page-1\")", None),
    n("meta", "getPost", "string", "Read one post by ID.", "getPost(\"post-1\")", None),
    n("meta", "createPost", "string", "Publish a post from JSON.", "createPost(\"page-1\", \"{\\\"message\\\":\\\"Tea today\\\"}\")", None),
    n("meta", "deletePost", "string", "Delete a post.", "deletePost(\"post-1\")", None),
    n("meta", "request", "string", "Call any path of Meta with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("meta", "requestBytes", "string", "Call any path of Meta with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("linkedin", "getProfile", "string", "Read the signed-in profile.", "getProfile()", None),
    n("linkedin", "createPost", "string", "Publish a post from JSON. The reply holds the ID.", "createPost(\"{\\\"author\\\":\\\"urn:li:person:1\\\",\\\"commentary\\\":\\\"Tea today\\\",\\\"visibility\\\":\\\"PUBLIC\\\",\\\"lifecycleState\\\":\\\"PUBLISHED\\\",\\\"distribution\\\":{\\\"feedDistribution\\\":\\\"MAIN_FEED\\\"}}\")", None),
    n("linkedin", "getPost", "string", "Read one post by its LinkedIn name.", "getPost(\"urn:li:share:1\")", None),
    n("linkedin", "deletePost", "string", "Delete a post by its LinkedIn name.", "deletePost(\"urn:li:share:1\")", None),
    n("linkedin", "request", "string", "Call any path of LinkedIn with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("linkedin", "requestBytes", "string", "Call any path of LinkedIn with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("youtube", "search", "string", "Search videos.", "search(\"tea\")", None),
    n("youtube", "getVideo", "string", "Read one video by ID.", "getVideo(\"video-1\")", None),
    n("youtube", "listPlaylists", "string", "List the playlists of one channel, or your own when the text is empty.", "listPlaylists(\"\")", None),
    n("youtube", "request", "string", "Call any path of YouTube with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("youtube", "requestBytes", "string", "Call any path of YouTube with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("tiktok", "listVideos", "string", "List your videos. Leave the text empty for the newest 20.", "listVideos(\"\")", None),
    n("tiktok", "getVideo", "string", "Read one video by ID.", "getVideo(\"video-1\")", None),
    n("tiktok", "request", "string", "Call any path of TikTok with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("tiktok", "requestBytes", "string", "Call any path of TikTok with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("reddit", "listPosts", "string", "List the hot posts of one community.", "listPosts(\"tea\")", None),
    n("reddit", "getPost", "string", "Read one post by ID.", "getPost(\"post-1\")", None),
    n("reddit", "submitPost", "string", "Submit a post from JSON.", "submitPost(\"{\\\"sr\\\":\\\"tea\\\",\\\"kind\\\":\\\"self\\\",\\\"title\\\":\\\"Tea\\\",\\\"text\\\":\\\"Hi\\\"}\")", None),
    n("reddit", "comment", "string", "Add a comment from JSON.", "comment(\"{\\\"thing_id\\\":\\\"t3_abc\\\",\\\"text\\\":\\\"Thanks\\\"}\")", None),
    n("reddit", "request", "string", "Call any path of Reddit with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("reddit", "requestBytes", "string", "Call any path of Reddit with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("airtable", "listRecords", "string", "List records in a table.", "listRecords(\"base-1\", \"Menu\")", None),
    n("airtable", "getRecord", "string", "Read one record by ID.", "getRecord(\"base-1\", \"Menu\", \"rec-1\")", None),
    n("airtable", "createRecord", "string", "Create a record from JSON.", "createRecord(\"base-1\", \"Menu\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("airtable", "updateRecord", "string", "Update a record from JSON.", "updateRecord(\"base-1\", \"Menu\", \"rec-1\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("airtable", "deleteRecord", "string", "Delete a record.", "deleteRecord(\"base-1\", \"Menu\", \"rec-1\")", None),
    n("airtable", "request", "string", "Call any path of Airtable with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("airtable", "requestBytes", "string", "Call any path of Airtable with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("asana", "listTasks", "string", "List tasks. Name a project, section or assignee in the fields.", "listTasks(\"project=123\")", None),
    n("asana", "getTask", "string", "Read one task by ID.", "getTask(\"task-1\")", None),
    n("asana", "createTask", "string", "Create a task from JSON.", "createTask(\"{\\\"name\\\":\\\"Order tea\\\"}\")", None),
    n("asana", "updateTask", "string", "Update a task from JSON.", "updateTask(\"task-1\", \"{\\\"name\\\":\\\"Order tea\\\"}\")", None),
    n("asana", "deleteTask", "string", "Delete a task.", "deleteTask(\"task-1\")", None),
    n("asana", "request", "string", "Call any path of Asana with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("asana", "requestBytes", "string", "Call any path of Asana with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("jira", "searchIssues", "string", "Search issues with a JQL question that names a limit, such as a project.", "searchIssues(\"project = CAFE\")", None),
    n("jira", "getIssue", "string", "Read one issue by ID.", "getIssue(\"CAFE-1\")", None),
    n("jira", "createIssue", "string", "Create an issue from JSON.", "createIssue(\"{\\\"fields\\\":{\\\"project\\\":{\\\"key\\\":\\\"CAFE\\\"},\\\"issuetype\\\":{\\\"name\\\":\\\"Task\\\"},\\\"summary\\\":\\\"Order tea\\\"}}\")", None),
    n("jira", "updateIssue", "string", "Update an issue from JSON.", "updateIssue(\"CAFE-1\", \"{\\\"fields\\\":{\\\"summary\\\":\\\"Order tea\\\"}}\")", None),
    n("jira", "commentIssue", "string", "Add a comment to an issue.", "commentIssue(\"CAFE-1\", \"{\\\"body\\\":\\\"Done\\\"}\")", None),
    n("jira", "deleteIssue", "string", "Delete an issue.", "deleteIssue(\"CAFE-1\")", None),
    n("jira", "request", "string", "Call any path of Jira with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("jira", "requestBytes", "string", "Call any path of Jira with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("clickup", "listTasks", "string", "List tasks in a list.", "listTasks(\"list-1\")", None),
    n("clickup", "getTask", "string", "Read one task by ID.", "getTask(\"task-1\")", None),
    n("clickup", "createTask", "string", "Create a task from JSON.", "createTask(\"list-1\", \"{\\\"name\\\":\\\"Order tea\\\"}\")", None),
    n("clickup", "updateTask", "string", "Update a task from JSON.", "updateTask(\"task-1\", \"{\\\"name\\\":\\\"Order tea\\\"}\")", None),
    n("clickup", "deleteTask", "string", "Delete a task.", "deleteTask(\"task-1\")", None),
    n("clickup", "request", "string", "Call any path of ClickUp with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("clickup", "requestBytes", "string", "Call any path of ClickUp with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("trello", "listBoards", "string", "List boards.", "listBoards()", None),
    n("trello", "listCards", "string", "List cards on a board.", "listCards(\"board-1\")", None),
    n("trello", "getCard", "string", "Read one card by ID.", "getCard(\"card-1\")", None),
    n("trello", "createCard", "string", "Create a card from JSON.", "createCard(\"{\\\"name\\\":\\\"Order tea\\\"}\")", None),
    n("trello", "updateCard", "string", "Update a card from JSON.", "updateCard(\"card-1\", \"{\\\"name\\\":\\\"Order tea\\\"}\")", None),
    n("trello", "deleteCard", "string", "Delete a card.", "deleteCard(\"card-1\")", None),
    n("trello", "request", "string", "Call any path of Trello with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("trello", "requestBytes", "string", "Call any path of Trello with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("calendly", "getUser", "string", "Read the signed-in user.", "getUser()", None),
    n("calendly", "listEvents", "string", "List events. Name a user or an organization in the fields.", "listEvents(\"user=https://api.calendly.com/users/ME\")", None),
    n("calendly", "getEvent", "string", "Read one event by ID.", "getEvent(\"event-1\")", None),
    n("calendly", "listInvitees", "string", "List invitees for an event.", "listInvitees(\"event-1\")", None),
    n("calendly", "cancelEvent", "string", "Cancel an event.", "cancelEvent(\"event-1\", \"{\\\"reason\\\":\\\"Closed\\\"}\")", None),
    n("calendly", "request", "string", "Call any path of Calendly with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("calendly", "requestBytes", "string", "Call any path of Calendly with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("docusign", "listEnvelopes", "string", "List envelopes. Name a start date in the fields.", "listEnvelopes(\"from_date=2026-12-01\")", None),
    n("docusign", "getEnvelope", "string", "Read one envelope by ID.", "getEnvelope(\"env-1\")", None),
    n("docusign", "createEnvelope", "string", "Create an envelope from JSON.", "createEnvelope(\"{\\\"emailSubject\\\":\\\"Menu\\\",\\\"status\\\":\\\"created\\\"}\")", None),
    n("docusign", "updateEnvelope", "string", "Update an envelope from JSON.", "updateEnvelope(\"env-1\", \"{\\\"status\\\":\\\"sent\\\"}\")", None),
    n("docusign", "request", "string", "Call any path of DocuSign with your token and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("docusign", "requestBytes", "string", "Call any path of DocuSign with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("supabase", "select", "string", "Read rows from a table with a PostgREST query.", "select(\"menu\", \"select=name\")", None),
    n("supabase", "insert", "string", "Insert one JSON row into a table.", "insert(\"menu\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("supabase", "update", "string", "Change matching rows with a JSON object.", "update(\"menu\", \"name=eq.Tea\", \"{\\\"price\\\":3}\")", None),
    n("supabase", "remove", "string", "Delete matching rows from a table.", "remove(\"menu\", \"name=eq.Tea\")", None),
    n("supabase", "request", "string", "Call any path of Supabase with your token and return the reply as text.", "request(\"GET\", \"/rest/v1/menu?select=name\", \"\")", None),
    n("supabase", "requestBytes", "string", "Call any path of Supabase with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("firebase", "get", "string", "Read the JSON saved at a path.", "get(\"menus/today\")", None),
    n("firebase", "set", "string", "Save JSON at a path. Replace any older value.", "set(\"menus/today\", \"{\\\"item\\\":\\\"Tea\\\"}\")", None),
    n("firebase", "remove", "string", "Delete the value at a path.", "remove(\"menus/today\")", None),
    n("firebase", "update", "string", "Change some fields at a path and keep the others.", "update(\"menus/today\", \"{\\\"price\\\":3}\")", None),
    n("firebase", "push", "string", "Add a value under a path and return its new name.", "push(\"orders\", \"{\\\"item\\\":\\\"Tea\\\"}\")", None),
    n("firebase", "request", "string", "Call any path of Firebase with your token and return the reply as text.", "request(\"GET\", \"/menus.json?shallow=true\", \"\")", None),
    n("firebase", "requestBytes", "string", "Call any path of Firebase with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("auth0", "getUser", "string", "Read one user by ID.", "getUser(\"auth0|1\")", None),
    n("auth0", "createUser", "string", "Create a user from JSON.", "createUser(\"{\\\"email\\\":\\\"sam@example.com\\\"}\")", None),
    n("auth0", "listUsers", "string", "List users with a query string.", "listUsers(\"q=email:sam@example.com\")", None),
    n("auth0", "updateUser", "string", "Change the fields of one user.", "updateUser(\"auth0|1\", \"{\\\"name\\\":\\\"Sam\\\"}\")", None),
    n("auth0", "deleteUser", "string", "Delete one user for good.", "deleteUser(\"auth0|1\")", None),
    n("auth0", "request", "string", "Call any path of Auth0 with your token and return the reply as text.", "request(\"GET\", \"/api/v2/roles\", \"\")", None),
    n("auth0", "requestBytes", "string", "Call any path of Auth0 with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("clerk", "getUser", "string", "Read one user by ID.", "getUser(\"user_1\")", None),
    n("clerk", "listUsers", "string", "List users with a query string.", "listUsers(\"limit=10\")", None),
    n("clerk", "createUser", "string", "Create a user from JSON.", "createUser(\"{\\\"email_address\\\":[\\\"sam@example.com\\\"]}\")", None),
    n("clerk", "updateUser", "string", "Change the fields of one user.", "updateUser(\"user_1\", \"{\\\"first_name\\\":\\\"Sam\\\"}\")", None),
    n("clerk", "deleteUser", "string", "Delete one user for good.", "deleteUser(\"user_1\")", None),
    n("clerk", "request", "string", "Call any path of Clerk with your token and return the reply as text.", "request(\"GET\", \"/v1/organizations\", \"\")", None),
    n("clerk", "requestBytes", "string", "Call any path of Clerk with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("s3", "get", "string", "Read a text file from S3. Fail if there is none.", "get(\"cafe\", \"menu.txt\")", None),
    n("s3", "put", "string", "Save text in S3. Replace an older file with the same key.", "put(\"cafe\", \"menu.txt\", \"Tea\")", None),
    n("s3", "delete", "string", "Delete an S3 object. Succeed even if it was already gone.", "delete(\"cafe\", \"menu.txt\")", None),
    n("s3", "request", "string", "Call any part of S3 with a signed request and return the reply as text.", "request(\"GET\", \"/cafe?list-type=2&prefix=menus/\", \"\")", None),
    n("s3", "requestBytes", "string", "Call any part of S3 with a signed request and return a file as base64.", "requestBytes(\"GET\", \"/cafe/menu.pdf\", \"\")", None),
    n("r2", "get", "string", "Read a text file from R2. Fail if there is none.", "get(\"menu.txt\")", None),
    n("r2", "put", "string", "Save text in R2. Replace an older file with the same key.", "put(\"menu.txt\", \"Tea\")", None),
    n("r2", "delete", "string", "Delete an R2 object.", "delete(\"menu.txt\")", None),
    n("r2", "request", "string", "Call any part of R2 with a signed request and return the reply as text.", "request(\"GET\", \"/BUCKET?list-type=2&prefix=menus/\", \"\")", None),
    n("r2", "requestBytes", "string", "Call any part of R2 with a signed request and return a file as base64.", "requestBytes(\"GET\", \"/BUCKET/menu.pdf\", \"\")", None),
    n("datadog", "metric", "string", "Send one metric value.", "metric(\"cafe.cups\", \"3\")", None),
    n("datadog", "log", "string", "Send one log message.", "log(\"menu missing\")", None),
    n("datadog", "event", "string", "Send one event with a title and text.", "event(\"Oven\", \"The oven is down\")", None),
    n("datadog", "request", "string", "Call any path of Datadog with your token and return the reply as text.", "request(\"GET\", \"/api/v1/monitor\", \"\")", None),
    n("datadog", "requestBytes", "string", "Call any path of Datadog with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("sentry", "capture", "string", "Send one error message.", "capture(\"menu missing\")", None),
    n("sentry", "event", "string", "Send one JSON event.", "event(\"{\\\"message\\\":\\\"menu missing\\\"}\")", None),
    n("sentry", "request", "string", "Call any path of Sentry with your token and return the reply as text.", "request(\"GET\", \"/api/0/organizations/\", \"\")", None),
    n("sentry", "requestBytes", "string", "Call any path of Sentry with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("pagerduty", "trigger", "string", "Open an alert with a short summary.", "trigger(\"oven down\")", None),
    n("pagerduty", "resolve", "string", "Resolve an alert with its dedup key.", "resolve(\"oven-1\")", None),
    n("pagerduty", "acknowledge", "string", "Acknowledge an alert with its dedup key.", "acknowledge(\"oven-1\")", None),
    n("pagerduty", "request", "string", "Call any path of PagerDuty with your token and return the reply as text.", "request(\"GET\", \"/incidents\", \"\")", None),
    n("pagerduty", "requestBytes", "string", "Call any path of PagerDuty with your token and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("stripe", "createCustomer", "string", "Create a Stripe customer from a JSON object of fields.", "createCustomer(\"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("stripe", "getCustomer", "string", "Read a Stripe customer by ID.", "getCustomer(\"cus_tea\")", None),
    n("stripe", "createPaymentIntent", "string", "Create a Stripe payment from a JSON object of fields.", "createPaymentIntent(\"{\\\"amount\\\":500,\\\"currency\\\":\\\"usd\\\"}\")", None),
    n("stripe", "getPaymentIntent", "string", "Read a Stripe payment by ID.", "getPaymentIntent(\"pi_tea\")", None),
    n("stripe", "createRefund", "string", "Refund a Stripe payment from a JSON object of fields.", "createRefund(\"{\\\"payment_intent\\\":\\\"pi_tea\\\"}\")", None),
    n("stripe", "updateCustomer", "string", "Change a Stripe customer by ID from a JSON object of fields.", "updateCustomer(\"cus_tea\", \"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("stripe", "confirmPaymentIntent", "string", "Confirm a Stripe payment by ID.", "confirmPaymentIntent(\"pi_tea\", \"{}\")", None),
    n("stripe", "capturePaymentIntent", "string", "Collect money that an earlier Stripe payment set aside.", "capturePaymentIntent(\"pi_tea\", \"{\\\"amount_to_capture\\\":500}\")", None),
    n("stripe", "cancelPaymentIntent", "string", "Cancel a Stripe payment by ID.", "cancelPaymentIntent(\"pi_tea\", \"{}\")", None),
    n("stripe", "createSetupIntent", "string", "Start saving a card for later from a JSON object of fields.", "createSetupIntent(\"{\\\"customer\\\":\\\"cus_tea\\\"}\")", None),
    n("stripe", "getSetupIntent", "string", "Read a Stripe setup intent by ID.", "getSetupIntent(\"seti_tea\")", None),
    n("stripe", "getPaymentMethod", "string", "Read a saved Stripe payment method by ID.", "getPaymentMethod(\"pm_tea\")", None),
    n("stripe", "listPaymentMethods", "string", "List the payment methods saved for a Stripe customer.", "listPaymentMethods(\"cus_tea\")", None),
    n("stripe", "attachPaymentMethod", "string", "Save a payment method for the customer named in the fields.", "attachPaymentMethod(\"pm_tea\", \"{\\\"customer\\\":\\\"cus_tea\\\"}\")", None),
    n("stripe", "detachPaymentMethod", "string", "Remove a saved payment method from its Stripe customer.", "detachPaymentMethod(\"pm_tea\")", None),
    n("stripe", "createCheckoutSession", "string", "Create a Stripe Checkout page from a JSON object of fields.", "createCheckoutSession(\"{\\\"mode\\\":\\\"payment\\\",\\\"line_items[0][price]\\\":\\\"price_tea\\\",\\\"line_items[0][quantity]\\\":1}\")", None),
    n("stripe", "getCheckoutSession", "string", "Read a Stripe Checkout session by ID.", "getCheckoutSession(\"cs_tea\")", None),
    n("stripe", "createPortalSession", "string", "Create a page where a customer manages their billing.", "createPortalSession(\"{\\\"customer\\\":\\\"cus_tea\\\"}\")", None),
    n("stripe", "createSubscription", "string", "Start a Stripe subscription from a JSON object of fields.", "createSubscription(\"{\\\"customer\\\":\\\"cus_tea\\\",\\\"items[0][price]\\\":\\\"price_tea\\\"}\")", None),
    n("stripe", "getSubscription", "string", "Read a Stripe subscription by ID.", "getSubscription(\"sub_tea\")", None),
    n("stripe", "updateSubscription", "string", "Change a Stripe subscription by ID from a JSON object of fields.", "updateSubscription(\"sub_tea\", \"{\\\"cancel_at_period_end\\\":true}\")", None),
    n("stripe", "cancelSubscription", "string", "End a Stripe subscription now.", "cancelSubscription(\"sub_tea\")", None),
    n("stripe", "createInvoiceItem", "string", "Add a line to a customer's next Stripe invoice.", "createInvoiceItem(\"{\\\"customer\\\":\\\"cus_tea\\\",\\\"amount\\\":500,\\\"currency\\\":\\\"usd\\\"}\")", None),
    n("stripe", "createInvoice", "string", "Create a draft Stripe invoice from a JSON object of fields.", "createInvoice(\"{\\\"customer\\\":\\\"cus_tea\\\"}\")", None),
    n("stripe", "getInvoice", "string", "Read a Stripe invoice by ID.", "getInvoice(\"in_tea\")", None),
    n("stripe", "finalizeInvoice", "string", "Finish a draft Stripe invoice so it can be paid.", "finalizeInvoice(\"in_tea\")", None),
    n("stripe", "payInvoice", "string", "Collect payment for a Stripe invoice.", "payInvoice(\"in_tea\", \"{}\")", None),
    n("stripe", "createTransfer", "string", "Send money to a connected Stripe account.", "createTransfer(\"{\\\"amount\\\":500,\\\"currency\\\":\\\"usd\\\",\\\"destination\\\":\\\"acct_tea\\\"}\")", None),
    n("stripe", "createConnectionToken", "string", "Create a short-lived token that a Stripe card reader app needs.", "createConnectionToken()", None),
    n("stripe", "request", "string", "Call any path of Stripe with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("stripe", "requestBytes", "string", "Call any path of Stripe with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("slack", "postMessage", "string", "Post a message to a Slack channel.", "postMessage(\"cafe\", \"Tea is ready\")", None),
    n("slack", "updateMessage", "string", "Change a Slack message.", "updateMessage(\"cafe\", \"123.456\", \"Tea is ready\")", None),
    n("slack", "listChannels", "string", "List Slack channels as JSON.", "listChannels()", None),
    n("slack", "getUser", "string", "Read a Slack user by ID.", "getUser(\"U123\")", None),
    n("slack", "request", "string", "Call any path of Slack with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("slack", "requestBytes", "string", "Call any path of Slack with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("twilio", "sendSms", "string", "Send a text message with Twilio.", "sendSms(\"+15555550100\", \"+15555550101\", \"Tea is ready\")", None),
    n("twilio", "getMessage", "string", "Read a Twilio message by SID.", "getMessage(\"SM123\")", None),
    n("twilio", "listMessages", "string", "List recent Twilio messages as JSON.", "listMessages()", None),
    n("twilio", "sendMessage", "string", "Send a text or picture message with the fields you choose.", "sendMessage(\"{\\\"To\\\":\\\"+15555550100\\\",\\\"From\\\":\\\"+15555550101\\\",\\\"Body\\\":\\\"Tea is ready\\\",\\\"MediaUrl\\\":\\\"https://example.com/tea.jpg\\\"}\")", None),
    n("twilio", "createCall", "string", "Start a phone call.", "createCall(\"{\\\"To\\\":\\\"+15555550100\\\",\\\"From\\\":\\\"+15555550101\\\",\\\"Url\\\":\\\"https://example.com/call.xml\\\"}\")", None),
    n("twilio", "getCall", "string", "Read a phone call by SID.", "getCall(\"CA123\")", None),
    n("twilio", "updateCall", "string", "Change or end a phone call.", "updateCall(\"CA123\", \"{\\\"Status\\\":\\\"completed\\\"}\")", None),
    n("twilio", "searchNumbers", "string", "List local phone numbers for sale in a country and area code.", "searchNumbers(\"US\", \"415\")", None),
    n("twilio", "buyNumber", "string", "Buy a phone number. Twilio charges for it.", "buyNumber(\"{\\\"PhoneNumber\\\":\\\"+15555550101\\\"}\")", None),
    n("twilio", "listNumbers", "string", "List the phone numbers that you own.", "listNumbers()", None),
    n("twilio", "updateNumber", "string", "Change the settings of a phone number.", "updateNumber(\"PN123\", \"{\\\"SmsUrl\\\":\\\"https://example.com/texts\\\"}\")", None),
    n("twilio", "releaseNumber", "string", "Give up a phone number.", "releaseNumber(\"PN123\")", None),
    n("twilio", "createMessagingService", "string", "Create a messaging service that sends from a group of numbers.", "createMessagingService(\"{\\\"FriendlyName\\\":\\\"Cafe texts\\\"}\")", None),
    n("twilio", "listMessagingServices", "string", "List your messaging services.", "listMessagingServices()", None),
    n("twilio", "addServiceNumber", "string", "Add a phone number to a messaging service.", "addServiceNumber(\"MG123\", \"{\\\"PhoneNumberSid\\\":\\\"PN123\\\"}\")", None),
    n("twilio", "startVerification", "string", "Send someone a sign-in code with Twilio Verify.", "startVerification(\"VA123\", \"+15555550100\", \"sms\")", None),
    n("twilio", "checkVerification", "string", "Check the code that someone typed.", "checkVerification(\"VA123\", \"+15555550100\", \"123456\")", None),
    n("twilio", "request", "string", "Call any path of Twilio with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("twilio", "requestBytes", "string", "Call any path of Twilio with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("sendgrid", "sendEmail", "string", "Send an email with SendGrid from a JSON body.", "sendEmail(\"{\\\"personalizations\\\":[]}\")", None),
    n("sendgrid", "request", "string", "Call any path of SendGrid with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("sendgrid", "requestBytes", "string", "Call any path of SendGrid with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("resend", "sendEmail", "string", "Send an email with Resend from a JSON body.", "sendEmail(\"{\\\"from\\\":\\\"cafe@example.com\\\",\\\"to\\\":[\\\"guest@example.com\\\"],\\\"subject\\\":\\\"Tea\\\",\\\"text\\\":\\\"Ready\\\"}\")", None),
    n("resend", "getEmail", "string", "Read a Resend email by ID.", "getEmail(\"email_tea\")", None),
    n("resend", "request", "string", "Call any path of Resend with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("resend", "requestBytes", "string", "Call any path of Resend with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("discord", "sendMessage", "string", "Post a message to a Discord channel.", "sendMessage(\"123\", \"Tea is ready\")", None),
    n("discord", "getChannel", "string", "Read a Discord channel by ID.", "getChannel(\"123\")", None),
    n("discord", "editMessage", "string", "Change a Discord message.", "editMessage(\"123\", \"456\", \"Tea is ready\")", None),
    n("discord", "deleteMessage", "string", "Delete a Discord message.", "deleteMessage(\"123\", \"456\")", None),
    n("discord", "getMe", "string", "Read the Discord bot that owns the token.", "getMe()", None),
    n("discord", "request", "string", "Call any path of Discord with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("discord", "requestBytes", "string", "Call any path of Discord with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("openai", "chat", "string", "Send a chat request to OpenAI as JSON.", "chat(\"{\\\"model\\\":\\\"gpt-4.1-mini\\\",\\\"messages\\\":[]}\")", None),
    n("openai", "embeddings", "string", "Ask OpenAI for embeddings from a JSON body.", "embeddings(\"{\\\"model\\\":\\\"text-embedding-3-small\\\",\\\"input\\\":\\\"Tea\\\"}\")", None),
    n("openai", "listModels", "string", "List OpenAI models as JSON.", "listModels()", None),
    n("openai", "request", "string", "Call any path of OpenAI with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("openai", "requestBytes", "string", "Call any path of OpenAI with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("anthropic", "messages", "string", "Send a message request to Anthropic as JSON.", "messages(\"{\\\"model\\\":\\\"claude-3-5-haiku-latest\\\",\\\"max_tokens\\\":32,\\\"messages\\\":[]}\")", None),
    n("anthropic", "request", "string", "Call any path of Anthropic with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("anthropic", "requestBytes", "string", "Call any path of Anthropic with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("xai", "chat", "string", "Send a chat request to xAI as JSON.", "chat(\"{\\\"model\\\":\\\"grok-2\\\",\\\"messages\\\":[]}\")", None),
    n("xai", "listModels", "string", "List xAI models as JSON.", "listModels()", None),
    n("xai", "request", "string", "Call any path of xAI with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("xai", "requestBytes", "string", "Call any path of xAI with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("github", "getRepo", "string", "Read a GitHub repository.", "getRepo(\"cafe\", \"menu\")", None),
    n("github", "listIssues", "string", "List issues in a GitHub repository.", "listIssues(\"cafe\", \"menu\")", None),
    n("github", "createIssue", "string", "Create a GitHub issue from a JSON body.", "createIssue(\"cafe\", \"menu\", \"{\\\"title\\\":\\\"Tea\\\"}\")", None),
    n("github", "getUser", "string", "Read a GitHub user by login.", "getUser(\"cafe\")", None),
    n("github", "listPulls", "string", "List pull requests in a GitHub repository.", "listPulls(\"cafe\", \"menu\")", None),
    n("github", "request", "string", "Call any path of GitHub with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("github", "requestBytes", "string", "Call any path of GitHub with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("linear", "query", "string", "Send a GraphQL request to Linear as JSON.", "query(\"{\\\"query\\\":\\\"{ viewer { id } }\\\"}\")", None),
    n("linear", "createIssue", "string", "Create a Linear issue from a JSON body.", "createIssue(\"{\\\"title\\\":\\\"Tea\\\"}\")", None),
    n("linear", "getIssue", "string", "Read a Linear issue by ID.", "getIssue(\"issue-id\")", None),
    n("linear", "request", "string", "Call any path of Linear with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("linear", "requestBytes", "string", "Call any path of Linear with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("notion", "getPage", "string", "Read a Notion page by ID.", "getPage(\"page-id\")", None),
    n("notion", "queryDatabase", "string", "Query a Notion database with a JSON body.", "queryDatabase(\"db-id\", \"{}\")", None),
    n("notion", "createPage", "string", "Create a Notion page from a JSON body.", "createPage(\"{\\\"parent\\\":{}}\")", None),
    n("notion", "search", "string", "Search Notion with a JSON body.", "search(\"{\\\"query\\\":\\\"Tea\\\"}\")", None),
    n("notion", "request", "string", "Call any path of Notion with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("notion", "requestBytes", "string", "Call any path of Notion with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("hubspot", "getContact", "string", "Read a HubSpot contact by ID.", "getContact(\"123\")", None),
    n("hubspot", "createContact", "string", "Create a HubSpot contact from a JSON body.", "createContact(\"{\\\"properties\\\":{}}\")", None),
    n("hubspot", "updateContact", "string", "Update a HubSpot contact from a JSON body.", "updateContact(\"123\", \"{\\\"properties\\\":{}}\")", None),
    n("hubspot", "listContacts", "string", "List HubSpot contacts as JSON.", "listContacts()", None),
    n("hubspot", "request", "string", "Call any path of HubSpot with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("hubspot", "requestBytes", "string", "Call any path of HubSpot with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("salesforce", "query", "string", "Run a Salesforce SOQL query.", "query(\"SELECT Id FROM Account\")", None),
    n("salesforce", "getRecord", "string", "Read a Salesforce record by type and ID.", "getRecord(\"Account\", \"001\")", None),
    n("salesforce", "createRecord", "string", "Create a Salesforce record from a JSON body.", "createRecord(\"Account\", \"{\\\"Name\\\":\\\"Tea\\\"}\")", None),
    n("salesforce", "updateRecord", "string", "Update a Salesforce record from a JSON body.", "updateRecord(\"Account\", \"001\", \"{\\\"Name\\\":\\\"Tea\\\"}\")", None),
    n("salesforce", "request", "string", "Call any path of Salesforce with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("salesforce", "requestBytes", "string", "Call any path of Salesforce with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("cgi", "formField", "string", "Read one field from a POST body of up to 8192 bytes. Reject missing or duplicate fields.", "formField(\"name\")", None),
    n("fs", "readBytes", "bytes", "Read up to 1 MiB, including binary data.", "readBytes(\"photo.png\")", None),
    n("fs", "readText", "string", "Read a UTF-8 file. Fail if it is missing, too large or not text.", "readText(\"menu.txt\")", None),
    n("fs", "writeText", "string", "Replace a file or create a new one. Return OK.", "writeText(\"menu.txt\", \"Tea\")", None),
    n("fs", "appendText", "string", "Add text to the end of a file or create a new one. Return OK.", "appendText(\"orders.txt\", \"Tea\\n\")", None),
    n("fs", "exists", "boolean", "Return true if a file or folder has this path.", "exists(\"menu.txt\")", None),
    n("fs", "removeFile", "string", "Delete a file. Folders stay. Return OK.", "removeFile(\"menu.txt\")", None),
    n("fs", "createDir", "string", "Create a folder and any missing parents. An existing folder is fine.", "createDir(\"orders\")", None),
    n("fs", "listDir", "string", "Return a JSON array of names in a folder, in order.", "listDir(\"orders\")", None),
    n("path", "join", "string", "Join a folder and a child path.", "join(\"cafe\", \"menu.txt\")", None),
    n("path", "dirname", "string", "Return the folder part of a path.", "dirname(\"cafe/menu.txt\")", None),
    n("path", "basename", "string", "Return the last name in a path.", "basename(\"cafe/menu.txt\")", None),
    n("path", "extension", "string", "Return the file extension without the dot.", "extension(\"cafe/menu.txt\")", None),
    n("path", "normalize", "string", "Remove . and .. from a path.", "normalize(\"cafe/../menu.txt\")", None),
    n("env", "get", "string", "Read an environment variable. Fail if it is not set.", "get(\"CAFE_NAME\")", None),
    n("env", "has", "boolean", "Return true if the variable is set.", "has(\"CAFE_NAME\")", None),
    n("env", "currentDir", "string", "Return the folder where the program runs. Native programs and servers only.", "currentDir()", Some(false)),
    n("time", "nowIso", "string", "Return the current UTC time as ISO text.", "nowIso()", None),
    n("time", "nowUnixMs", "string", "Return the current time in milliseconds since 1970, as text.", "nowUnixMs()", None),
    n("time", "formatUtc", "string", "Write a Unix millisecond time with a UTC pattern.", "formatUtc(\"1798018200000\", \"%Y-%m-%d\")", None),
    n("time", "parseIso", "string", "Turn an ISO date or time into milliseconds, as text.", "parseIso(\"2026-12-25\")", None),
    n("time", "sleepMs", "string", "Pause, then return OK. ms is a u32.", "sleepMs(500)", None),
    n("json", "get", "string", "Read one value from JSON with a pointer such as /items/0/name.", "get(\"{\\\"name\\\":\\\"Tea\\\"}\", \"/name\")", None),
    n("json", "pretty", "string", "Write JSON on many lines so it is easy to read.", "pretty(\"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("json", "minify", "string", "Write JSON without extra spaces.", "minify(\"{ \\\"name\\\": \\\"Tea\\\" }\")", None),
    n("json", "validate", "boolean", "Return true if the text is valid JSON.", "validate(\"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("regex", "isMatch", "boolean", "Return true if any part of the text matches the pattern.", "isMatch(\"[0-9]+\", \"Table 12\")", None),
    n("regex", "find", "string", "Return the first match. Fail if there is none.", "find(\"[0-9]+\", \"Table 12\")", None),
    n("regex", "replaceAll", "string", "Replace every match. $1 to $9 stand for groups.", "replaceAll(\"Table ([0-9]+)\", \"Table 12\", \"Seat $1\")", None),
    n("url", "parse", "string", "Split a web address into a JSON object of parts.", "parse(\"https://example.com/menu?day=fri\")", None),
    n("url", "encode", "string", "Encode text for use in a URL.", "encode(\"tea & cake\")", None),
    n("url", "decode", "string", "Decode URL text.", "decode(\"tea%20%26%20cake\")", None),
    n("url", "join", "string", "Resolve a relative address against a base URL.", "join(\"https://example.com/menu/\", \"tea\")", None),
    n("compress", "gzip", "string", "Pack text with gzip and return base64.", "gzip(\"Mint tea\")", None),
    n("compress", "gunzip", "string", "Unpack gzip data from base64.", "gunzip(gzip(\"Mint tea\"))", None),
    n("process", "args", "string", "Return the program arguments as a JSON array. The program name is omitted.", "args()", None),
    n("process", "run", "string", "Run another program and return JSON with code, stdout and stderr.", "run(\"echo\", \"[\\\"Tea\\\"]\")", None),
    n("process", "exit", "void", "End a command-line program with a u32 code from 0 to 255.", "exit(0)", None),
    n("sync", "set", "string", "Save a shared value. Replace an older value. Return OK.", "set(\"drink\", \"Mint tea\")", None),
    n("sync", "get", "string", "Read a shared value. Fail if there is none.", "get(\"drink\")", None),
    n("sync", "has", "boolean", "Return true if a shared value has this name.", "has(\"drink\")", None),
    n("sync", "remove", "string", "Remove a shared value. Succeed even if it was already gone.", "remove(\"drink\")", None),
    n("sync", "add", "string", "Add an i64 amount to a stored number and return the new total.", "add(\"visits\", \"1\")", None),
    n("sync", "swap", "string", "Replace a shared value and return the previous text, or empty text.", "swap(\"drink\", \"Chai\")", None),
    n("crypto", "sha256Bytes", "string", "Return the SHA-256 fingerprint of raw bytes as lowercase hex.", "sha256Bytes(Bytes.fromString(\"Tea\"))", None),
    n("crypto", "sha256", "string", "Return a SHA-256 fingerprint as 64 lowercase hex digits.", "sha256(\"Tea\")", None),
    n("crypto", "sha512", "string", "Return a SHA-512 fingerprint as 128 lowercase hex digits.", "sha512(\"Tea\")", None),
    n("crypto", "hmacSha256", "string", "Return an HMAC-SHA256 code as 64 lowercase hex digits.", "hmacSha256(\"Tea\", { keyEnv: \"NOTE_KEY\" })", None),
    n("crypto", "verifyHmacSha256", "boolean", "Return true if the HMAC matches and false if not.", "verifyHmacSha256(\"Tea\", hmacSha256(\"Tea\", { keyEnv: \"NOTE_KEY\" }), { keyEnv: \"NOTE_KEY\" })", None),
    n("crypto", "hmacSha1", "string", "Return an HMAC-SHA1 code as 40 lowercase hex digits, for services that still use it.", "hmacSha1(\"Tea\", { keyEnv: \"NOTE_KEY\" })", None),
    n("crypto", "verifyHmacSha1", "boolean", "Return true if the HMAC-SHA1 code matches and false if not.", "verifyHmacSha1(\"Tea\", hmacSha1(\"Tea\", { keyEnv: \"NOTE_KEY\" }), { keyEnv: \"NOTE_KEY\" })", None),
    n("crypto", "signJwt", "string", "Sign a token with a private key and return it. Add a key ID, or empty text for none.", "signJwt(\"{\\\"exp\\\":1900000000}\", \"key-1\", { keyEnv: \"SIGNING_KEY\" })", None),
    n("crypto", "verifyJwt", "string", "Check a sign-in token against public keys, an issuer and an audience, and return its claims as JSON.", "verifyJwt(\"token\", \"{}\", \"https://login.example\", \"cafe\")", None),
    n("crypto", "encrypt", "string", "Lock text with AES-GCM and return base64.", "encrypt(\"No nuts, please\", { keyEnv: \"NOTE_KEY\" })", None),
    n("crypto", "decrypt", "string", "Open text locked by encrypt. Fail if the text or key is wrong.", "decrypt(encrypt(\"Tea\", { keyEnv: \"NOTE_KEY\" }), { keyEnv: \"NOTE_KEY\" })", None),
    n("crypto", "hashPassword", "string", "Return an Argon2id password hash. Native programs and servers only.", "hashPassword(\"mint tea at noon\")", Some(false)),
    n("crypto", "verifyPassword", "boolean", "Return true if the password matches the saved hash. Native programs and servers only.", "verifyPassword(\"mint tea at noon\", hashPassword(\"mint tea at noon\"))", Some(false)),
    n("crypto", "randomBytes", "string", "Return random bytes as lowercase hex, two digits for each byte.", "randomBytes(8)", None),
    n("crypto", "randomUuid", "string", "Return a random version 4 ID.", "randomUuid()", None),
    n("crypto", "base64Encode", "string", "Encode text as base64.", "base64Encode(\"Tea\")", None),
    n("crypto", "base64Decode", "string", "Decode base64 text.", "base64Decode(\"VGVh\")", None),
    n("crypto", "base64UrlEncode", "string", "Encode text as web-safe base64.", "base64UrlEncode(\"Tea\")", None),
    n("crypto", "base64UrlDecode", "string", "Decode web-safe base64 text.", "base64UrlDecode(\"VGVh\")", None),
    n("crypto", "hexEncode", "string", "Encode text as lowercase hex.", "hexEncode(\"Tea\")", None),
    n("crypto", "hexDecode", "string", "Decode hex text.", "hexDecode(\"546561\")", None),
    n("apns", "send", "string", "Send items on Apple Push Notification service and return the reply as text.", "send(\"123\", \"{}\")", None),
    n("apns", "request", "string", "Call any path of Apple Push Notification service with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("apns", "requestBytes", "string", "Call any path of Apple Push Notification service with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("applepay", "startSession", "string", "Start session on Apple Pay and return the reply as text.", "startSession(\"{}\")", None),
    n("applepay", "request", "string", "Call any path of Apple Pay with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("applepay", "requestBytes", "string", "Call any path of Apple Pay with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("appstore", "getTransaction", "string", "Read transaction on the App Store and return the reply as text.", "getTransaction(\"123\")", None),
    n("appstore", "getTransactionHistory", "string", "Read transaction history on the App Store and return the reply as text.", "getTransactionHistory(\"123\")", None),
    n("appstore", "getSubscriptionStatuses", "string", "Read subscription statuses on the App Store and return the reply as text.", "getSubscriptionStatuses(\"123\")", None),
    n("appstore", "lookupOrder", "string", "Look up order on the App Store and return the reply as text.", "lookupOrder(\"123\")", None),
    n("appstore", "request", "string", "Call any path of the App Store with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("appstore", "requestBytes", "string", "Call any path of the App Store with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("cloudinary", "upload", "string", "Upload items on Cloudinary and return the reply as text.", "upload(\"123\", \"{}\")", None),
    n("cloudinary", "getResource", "string", "Read resource on Cloudinary and return the reply as text.", "getResource(\"123\", \"abc\")", None),
    n("cloudinary", "deleteResource", "string", "Delete one image by its public ID and return the reply as text.", "deleteResource(\"cafe\", \"menu/tea\")", None),
    n("cloudinary", "request", "string", "Call any path of Cloudinary with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("cloudinary", "requestBytes", "string", "Call any path of Cloudinary with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("cloudkit", "queryRecords", "string", "Call queryRecords on CloudKit and return the reply as text.", "queryRecords(\"123\", \"{}\")", None),
    n("cloudkit", "lookupRecords", "string", "Look up records on CloudKit and return the reply as text.", "lookupRecords(\"123\", \"{}\")", None),
    n("cloudkit", "modifyRecords", "string", "Change records on CloudKit and return the reply as text.", "modifyRecords(\"123\", \"{}\")", None),
    n("cloudkit", "request", "string", "Call any path of CloudKit with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("cloudkit", "requestBytes", "string", "Call any path of CloudKit with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("coinbase", "getAccounts", "string", "Read accounts on Coinbase and return the reply as text.", "getAccounts()", None),
    n("coinbase", "getAccount", "string", "Read account on Coinbase and return the reply as text.", "getAccount(\"123\")", None),
    n("coinbase", "sendMoney", "string", "Send money on Coinbase and return the reply as text.", "sendMoney(\"123\", \"{}\")", None),
    n("coinbase", "getExchangeRates", "string", "Read exchange rates on Coinbase and return the reply as text.", "getExchangeRates()", None),
    n("coinbase", "request", "string", "Call any path of Coinbase with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("coinbase", "requestBytes", "string", "Call any path of Coinbase with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("easypost", "createShipment", "string", "Create shipment on EasyPost and return the reply as text.", "createShipment(\"{}\")", None),
    n("easypost", "buyShipment", "string", "Buy shipment on EasyPost and return the reply as text.", "buyShipment(\"123\", \"{}\")", None),
    n("easypost", "getTracker", "string", "Read tracker on EasyPost and return the reply as text.", "getTracker(\"123\")", None),
    n("easypost", "createTracker", "string", "Create tracker on EasyPost and return the reply as text.", "createTracker(\"{}\")", None),
    n("easypost", "request", "string", "Call any path of EasyPost with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("easypost", "requestBytes", "string", "Call any path of EasyPost with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("elevenlabs", "textToSpeech", "string", "Turn text into speech with ElevenLabs and return the audio as base64.", "textToSpeech(\"123\", \"{}\")", None),
    n("elevenlabs", "listVoices", "string", "List voices on ElevenLabs and return the reply as text.", "listVoices()", None),
    n("elevenlabs", "getVoice", "string", "Read voice on ElevenLabs and return the reply as text.", "getVoice(\"123\")", None),
    n("elevenlabs", "request", "string", "Call any path of ElevenLabs with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("elevenlabs", "requestBytes", "string", "Call any path of ElevenLabs with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("fedex", "track", "string", "Track items on FedEx and return the reply as text.", "track(\"{}\")", None),
    n("fedex", "rate", "string", "Get rates for items on FedEx and return the reply as text.", "rate(\"{}\")", None),
    n("fedex", "ship", "string", "Ship items on FedEx and return the reply as text.", "ship(\"{}\")", None),
    n("fedex", "request", "string", "Call any path of FedEx with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("fedex", "requestBytes", "string", "Call any path of FedEx with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("figma", "getFile", "string", "Read file on Figma and return the reply as text.", "getFile(\"123\")", None),
    n("figma", "getFileNodes", "string", "Read file nodes on Figma and return the reply as text.", "getFileNodes(\"123\", \"1,2\")", None),
    n("figma", "getComments", "string", "Read comments on Figma and return the reply as text.", "getComments(\"123\")", None),
    n("figma", "postComment", "string", "Post comment on Figma and return the reply as text.", "postComment(\"123\", \"{}\")", None),
    n("figma", "request", "string", "Call any path of Figma with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("figma", "requestBytes", "string", "Call any path of Figma with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("freshdesk", "getTicket", "string", "Read ticket on Freshdesk and return the reply as text.", "getTicket(\"123\")", None),
    n("freshdesk", "createTicket", "string", "Create ticket on Freshdesk and return the reply as text.", "createTicket(\"{}\")", None),
    n("freshdesk", "listTickets", "string", "List tickets on Freshdesk and return the reply as text.", "listTickets()", None),
    n("freshdesk", "updateTicket", "string", "Change ticket on Freshdesk and return the reply as text.", "updateTicket(\"123\", \"{}\")", None),
    n("freshdesk", "request", "string", "Call any path of Freshdesk with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("freshdesk", "requestBytes", "string", "Call any path of Freshdesk with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("gmaps", "geocode", "string", "Look up items on Google Maps and return the reply as text.", "geocode(\"1 Main St\")", None),
    n("gmaps", "reverseGeocode", "string", "Look up the address of a map point with Google Maps and return the reply as text.", "reverseGeocode(\"43.1,-77.4\")", None),
    n("gmaps", "directions", "string", "Ask the older Directions service for a route and return the reply as text. New Google projects should use computeRoutes.", "directions(\"Rochester\", \"Buffalo\")", None),
    n("gmaps", "distanceMatrix", "string", "Ask the older Distance Matrix service for travel times and return the reply as text. New Google projects should use computeRouteMatrix.", "distanceMatrix(\"Rochester\", \"Buffalo\")", None),
    n("gmaps", "computeRoutes", "string", "Find a route between two places. The reply holds the time, distance and line to draw.", "computeRoutes(\"{}\")", None),
    n("gmaps", "computeRouteMatrix", "string", "Compare travel times between several places and return the reply as text.", "computeRouteMatrix(\"{}\")", None),
    n("gmaps", "searchPlaces", "string", "Find places that match a few words. The reply holds each ID, name and address.", "searchPlaces(\"tea in Rochester\")", None),
    n("gmaps", "getPlace", "string", "Read the name and address of a place by its ID.", "getPlace(\"abc123\")", None),
    n("gmaps", "request", "string", "Call any path of Google Maps with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("gmaps", "requestBytes", "string", "Call any path of Google Maps with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("intercom", "getContact", "string", "Read contact on Intercom and return the reply as text.", "getContact(\"123\")", None),
    n("intercom", "createContact", "string", "Create contact on Intercom and return the reply as text.", "createContact(\"{}\")", None),
    n("intercom", "listConversations", "string", "List conversations on Intercom and return the reply as text.", "listConversations()", None),
    n("intercom", "reply", "string", "Reply with items on Intercom and return the reply as text.", "reply(\"123\", \"{}\")", None),
    n("intercom", "request", "string", "Call any path of Intercom with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("intercom", "requestBytes", "string", "Call any path of Intercom with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("mapbox", "geocode", "string", "Look up items on Mapbox and return the reply as text.", "geocode(\"123\")", None),
    n("mapbox", "reverseGeocode", "string", "Look up the address of a map point with Mapbox and return the reply as text.", "reverseGeocode(\"123\")", None),
    n("mapbox", "directions", "string", "Call directions on Mapbox and return the reply as text.", "directions(\"123\")", None),
    n("mapbox", "request", "string", "Call any path of Mapbox with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("mapbox", "requestBytes", "string", "Call any path of Mapbox with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("mux", "createAsset", "string", "Create asset on Mux and return the reply as text.", "createAsset(\"{}\")", None),
    n("mux", "getAsset", "string", "Read asset on Mux and return the reply as text.", "getAsset(\"123\")", None),
    n("mux", "createLiveStream", "string", "Create live stream on Mux and return the reply as text.", "createLiveStream(\"{}\")", None),
    n("mux", "getLiveStream", "string", "Read live stream on Mux and return the reply as text.", "getLiveStream(\"123\")", None),
    n("mux", "request", "string", "Call any path of Mux with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("mux", "requestBytes", "string", "Call any path of Mux with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("openweather", "current", "string", "Read the current weather from OpenWeather and return the reply as text.", "current(\"tea\")", None),
    n("openweather", "forecast", "string", "Read the weather forecast from OpenWeather and return the reply as text.", "forecast(\"tea\")", None),
    n("openweather", "geocode", "string", "Look up items on OpenWeather and return the reply as text.", "geocode(\"tea\")", None),
    n("openweather", "request", "string", "Call any path of OpenWeather with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("openweather", "requestBytes", "string", "Call any path of OpenWeather with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("plaid", "createLinkToken", "string", "Create link token on Plaid and return the reply as text.", "createLinkToken(\"{}\")", None),
    n("plaid", "exchangePublicToken", "string", "Exchange public token on Plaid and return the reply as text.", "exchangePublicToken(\"{}\")", None),
    n("plaid", "getAccounts", "string", "Read accounts on Plaid and return the reply as text.", "getAccounts(\"{}\")", None),
    n("plaid", "getTransactions", "string", "Read transactions on Plaid and return the reply as text.", "getTransactions(\"{}\")", None),
    n("plaid", "request", "string", "Call any path of Plaid with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("plaid", "requestBytes", "string", "Call any path of Plaid with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("quickbooks", "getCompany", "string", "Read company on QuickBooks and return the reply as text.", "getCompany(\"123\")", None),
    n("quickbooks", "getInvoice", "string", "Read invoice on QuickBooks and return the reply as text.", "getInvoice(\"c1\", \"123\")", None),
    n("quickbooks", "createInvoice", "string", "Create invoice on QuickBooks and return the reply as text.", "createInvoice(\"123\", \"{}\")", None),
    n("quickbooks", "query", "string", "Run a query on QuickBooks and return the reply as text.", "query(\"123\", \"tea\")", None),
    n("quickbooks", "request", "string", "Call any path of QuickBooks with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("quickbooks", "requestBytes", "string", "Call any path of QuickBooks with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("shippo", "createShipment", "string", "Create shipment on Shippo and return the reply as text.", "createShipment(\"{}\")", None),
    n("shippo", "getRates", "string", "Read rates on Shippo and return the reply as text.", "getRates(\"123\")", None),
    n("shippo", "createTransaction", "string", "Create transaction on Shippo and return the reply as text.", "createTransaction(\"{}\")", None),
    n("shippo", "getTracking", "string", "Read tracking on Shippo and return the reply as text.", "getTracking(\"123\", \"abc\")", None),
    n("shippo", "request", "string", "Call any path of Shippo with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("shippo", "requestBytes", "string", "Call any path of Shippo with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("spotify", "getTrack", "string", "Read track on Spotify and return the reply as text.", "getTrack(\"123\")", None),
    n("spotify", "search", "string", "Search Spotify and return the reply as text.", "search(\"tea\")", None),
    n("spotify", "getPlaylist", "string", "Read playlist on Spotify and return the reply as text.", "getPlaylist(\"123\")", None),
    n("spotify", "getMe", "string", "Read the signed-in Spotify account.", "getMe()", None),
    n("spotify", "request", "string", "Call any path of Spotify with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("spotify", "requestBytes", "string", "Call any path of Spotify with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("ups", "track", "string", "Track items on UPS and return the reply as text.", "track(\"123\")", None),
    n("ups", "rate", "string", "Get rates for items on UPS and return the reply as text.", "rate(\"{}\")", None),
    n("ups", "ship", "string", "Ship items on UPS and return the reply as text.", "ship(\"{}\")", None),
    n("ups", "request", "string", "Call any path of UPS with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("ups", "requestBytes", "string", "Call any path of UPS with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("usps", "track", "string", "Track items on USPS and return the reply as text.", "track(\"123\")", None),
    n("usps", "rate", "string", "Get rates for items on USPS and return the reply as text.", "rate(\"{}\")", None),
    n("usps", "createLabel", "string", "Create label on USPS and return the reply as text.", "createLabel(\"{}\")", None),
    n("usps", "request", "string", "Call any path of USPS with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("usps", "requestBytes", "string", "Call any path of USPS with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("xero", "getOrganisation", "string", "Read organisation on Xero and return the reply as text.", "getOrganisation()", None),
    n("xero", "getInvoices", "string", "Read invoices on Xero and return the reply as text.", "getInvoices()", None),
    n("xero", "createInvoice", "string", "Create invoice on Xero and return the reply as text.", "createInvoice(\"{}\")", None),
    n("xero", "getContacts", "string", "Read contacts on Xero and return the reply as text.", "getContacts()", None),
    n("xero", "request", "string", "Call any path of Xero with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("xero", "requestBytes", "string", "Call any path of Xero with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),
    n("zendesk", "getTicket", "string", "Read ticket on Zendesk and return the reply as text.", "getTicket(\"123\")", None),
    n("zendesk", "createTicket", "string", "Create ticket on Zendesk and return the reply as text.", "createTicket(\"{}\")", None),
    n("zendesk", "listTickets", "string", "List tickets on Zendesk and return the reply as text.", "listTickets()", None),
    n("zendesk", "updateTicket", "string", "Change ticket on Zendesk and return the reply as text.", "updateTicket(\"123\", \"{}\")", None),
    n("zendesk", "request", "string", "Call any path of Zendesk with your key and return the reply as text.", "request(\"GET\", \"/menu\", \"\")", None),
    n("zendesk", "requestBytes", "string", "Call any path of Zendesk with your key and return a file as base64.", "requestBytes(\"GET\", \"/menu.pdf\", \"\")", None),

    n("csv", "parse", "string", "Read CSV text and return a JSON list of rows, where every cell is text.", "parse(\"name,price\nTea,3\")", None),
    n("csv", "parseRecords", "string", "Read CSV text whose first row names the columns and return a JSON list of objects.", "parseRecords(\"name,price\nTea,3\")", None),
    n("csv", "stringify", "string", "Turn a JSON list of rows into CSV text.", "stringify(\"[[\\\"name\\\",\\\"price\\\"],[\\\"Tea\\\",\\\"3\\\"]]\")", None),
    n("csv", "stringifyRecords", "string", "Turn a JSON list of objects into CSV text, with their names in the first row.", "stringifyRecords(\"[{\\\"name\\\":\\\"Tea\\\"}]\")", None),
    n("yaml", "parse", "string", "Read YAML text and return it as JSON text.", "parse(\"name: Tea\")", None),
    n("yaml", "stringify", "string", "Turn JSON text into YAML text.", "stringify(\"{\\\"name\\\":\\\"Tea\\\"}\")", None),
    n("toml", "parse", "string", "Read TOML text and return it as JSON text.", "parse(\"name = \\\"Tea\\\"\")", None),
    n("toml", "stringify", "string", "Turn JSON text into TOML text.", "stringify(\"{\\\"name\\\":\\\"Tea\\\"}\")", None),
];

const ERRORS: &[ErrorDoc] = &[
    ErrorDoc {
        code: "parse",
        description: "The file has a syntax or type mistake.",
        example: "blasto check broken.blasto --json",
    },
    ErrorDoc {
        code: "usage",
        description: "The command line is incomplete or mixes flags that cannot go together.",
        example: "blasto check --json --openapi",
    },
    ErrorDoc {
        code: "io",
        description: "A file could not be read or written.",
        example: "blasto check missing.blasto --json",
    },
    ErrorDoc {
        code: "target",
        description: "This build target cannot run the requested module or feature.",
        example: "blasto build app.blasto --target wasm32-wasip1",
    },
    ErrorDoc {
        code: "toolchain",
        description: "A required tool such as Cargo, a linker or Node.js is missing.",
        example: "blasto doctor",
    },
    ErrorDoc {
        code: "compile",
        description: "The generated Rust program failed to compile.",
        example: "blasto build app.blasto --emit=rust",
    },
    ErrorDoc {
        code: "runtime",
        description: "A test or program stopped while running.",
        example: "blasto test app.blasto --json",
    },
    ErrorDoc {
        code: "no_tests",
        description: "The file has no test cases for this command.",
        example: "blasto test examples/hello.blasto",
    },
    ErrorDoc {
        code: "import",
        description: "A PHP import or file import could not be read.",
        example: "blasto import php missing.php --list --json",
    },
    ErrorDoc {
        code: "browser",
        description: "A browser build needs a pure helper and supported types.",
        example: "blasto build app.blasto --emit=browser --function price",
    },
    ErrorDoc {
        code: "route",
        description: "A Worker or public route check failed.",
        example: "blasto doctor --target=cloudflare-workers app.blasto --json",
    },
    ErrorDoc {
        code: "function",
        description: "The named function is missing.",
        example: "blasto doc app.blasto --affected missing --json",
    },
    ErrorDoc {
        code: "inputs",
        description: "Command-line or reading-prompt inputs do not match main.",
        example: "blasto doc --read-prompt app.blasto --json -- 1",
    },
    ErrorDoc {
        code: "scope",
        description: "The selected helper cannot be used for this repair or generation step.",
        example: "blasto replay app.blasto --function price --json",
    },
    ErrorDoc {
        code: "expression",
        description: "A replacement expression is not allowed.",
        example: "blasto replay app.blasto --function price --reply reply.json --json",
    },
    ErrorDoc {
        code: "stale",
        description: "The source changed after the saved reply or report was made.",
        example: "blasto replay app.blasto --function price --reply reply.json --json",
    },
    ErrorDoc {
        code: "reply",
        description: "A saved model reply is missing or invalid.",
        example: "blasto fix app.blasto --function price --reply reply.json --json",
    },
    ErrorDoc {
        code: "model",
        description: "A model request failed or was not configured.",
        example: "blasto suggest-tests app.blasto --function price --configured --json",
    },
    ErrorDoc {
        code: "isolation",
        description: "The isolated Docker test environment is not ready.",
        example: "blasto test app.blasto --isolate --json",
    },
    ErrorDoc {
        code: "map",
        description: "A project map lookup failed.",
        example: "blasto map examples/shopping --find missing --json",
    },
    ErrorDoc {
        code: "save",
        description: "A new output file could not be saved.",
        example: "blasto check guests.blasto --json --suggest --save-as fixed.blasto",
    },
    ErrorDoc {
        code: "hidden_tests",
        description: "Hidden tests are missing or invalid.",
        example: "blasto fix app.blasto --function price --reply reply.json --hidden-tests hidden.tests --json",
    },
    ErrorDoc {
        code: "extra_tests",
        description: "An extra tests file is missing or invalid.",
        example: "blasto test app.blasto --extra-tests extra.tests --json",
    },
];

const fn n(
    module: &'static str,
    name: &'static str,
    result: &'static str,
    description: &'static str,
    example: &'static str,
    workers: Option<bool>,
) -> Note {
    Note {
        module,
        name,
        result,
        description,
        example,
        workers,
    }
}

fn module_targets(module: &Module) -> Targets {
    if module.worker.is_some() {
        WORKER
    } else {
        NATIVE
    }
}

fn input_label(input: &Input) -> String {
    match input {
        Input::Text(name) | Input::Count(name) => {
            let ty = if matches!(input, Input::Count(_)) {
                "u32"
            } else {
                "string"
            };
            format!("{name}: {ty}")
        }
        Input::Open(name) => format!("{name}: string"),
        Input::Bytes(name) => format!("{name}: bytes"),
        Input::Optional(name, _) => format!("{name}?: string"),
        Input::Values(name) => format!("{name}?: list | string"),
        Input::Choice(name, choices) => format!("{name}: {}", choices.join(" | ")),
    }
}

fn signature(function: &super::Function, result: &str) -> String {
    let inputs = function
        .inputs
        .iter()
        .map(input_label)
        .collect::<Vec<_>>()
        .join(", ");
    format!("{}({inputs}): {result}", function.name)
}

fn note(module: &str, name: &str) -> &'static Note {
    NOTES
        .iter()
        .find(|note| note.module == module && note.name == name)
        .unwrap_or_else(|| panic!("missing docs for blasto:{module}.{name}"))
}

fn option_note(module: &str, name: &str) -> &'static str {
    OPTIONS
        .iter()
        .find(|(module_name, option, _)| *module_name == module && *option == name)
        .map(|(_, _, description)| *description)
        .unwrap_or("Checked option for this module.")
}

fn guide_for(name: &str) -> String {
    match name {
        "cgi" => "docs/language/web.md".into(),
        "fs" | "path" | "env" | "time" | "json" | "regex" | "url" | "compress" | "process"
        | "sync" => "docs/language/core-modules.md".into(),
        "apns" => "docs/language/sdks.md".into(),
        "applepay" => "docs/language/sdks.md".into(),
        "appstore" => "docs/language/sdks.md".into(),
        "cloudinary" => "docs/language/sdks.md".into(),
        "cloudkit" => "docs/language/sdks.md".into(),
        "coinbase" => "docs/language/sdks.md".into(),
        "easypost" => "docs/language/sdks.md".into(),
        "elevenlabs" => "docs/language/sdks.md".into(),
        "fedex" => "docs/language/sdks.md".into(),
        "figma" => "docs/language/sdks.md".into(),
        "freshdesk" => "docs/language/sdks.md".into(),
        "gmaps" => "docs/language/sdks.md".into(),
        "intercom" => "docs/language/sdks.md".into(),
        "mapbox" => "docs/language/sdks.md".into(),
        "mux" => "docs/language/sdks.md".into(),
        "openweather" => "docs/language/sdks.md".into(),
        "plaid" => "docs/language/sdks.md".into(),
        "quickbooks" => "docs/language/sdks.md".into(),
        "shippo" => "docs/language/sdks.md".into(),
        "spotify" => "docs/language/sdks.md".into(),
        "ups" => "docs/language/sdks.md".into(),
        "usps" => "docs/language/sdks.md".into(),
        "xero" => "docs/language/sdks.md".into(),
        "zendesk" => "docs/language/sdks.md".into(),
        "stripe" | "slack" | "twilio" | "sendgrid" | "resend" | "discord" | "openai"
        | "anthropic" | "xai" | "github" | "linear" | "notion" | "hubspot" | "salesforce" => {
            "docs/language/services.md".into()
        }
        "csv" => "docs/language/core-modules.md".into(),
        "toml" => "docs/language/core-modules.md".into(),
        "yaml" => "docs/language/core-modules.md".into(),
        other => format!("docs/language/{other}.md"),
    }
}

fn catalog() -> Vec<ModuleDoc> {
    super::modules()
        .iter()
        .map(|module| {
            let summary = MODULES
                .iter()
                .find(|(name, _)| *name == module.name)
                .map(|(_, summary)| *summary)
                .unwrap_or("Standard library module.");
            let functions = module
                .functions
                .iter()
                .map(|function| {
                    let note = note(module.name, function.name);
                    let mut targets = module_targets(module);
                    if note.workers == Some(false) {
                        targets.workers = false;
                    }
                    FunctionDoc {
                        name: function.name,
                        signature: signature(function, note.result),
                        inputs: function.inputs.iter().map(input_label).collect(),
                        result: note.result,
                        description: note.description,
                        example: note.example,
                        targets,
                    }
                })
                .collect();
            let example = module
                .functions
                .first()
                .map(|function| note(module.name, function.name).example.to_string())
                .unwrap_or_default();
            ModuleDoc {
                name: format!("blasto:{}", module.name),
                summary,
                example,
                guide: guide_for(module.name),
                targets: module_targets(module),
                options: module
                    .options
                    .iter()
                    .map(|option| OptionDoc {
                        name: option.name,
                        description: option_note(module.name, option.name),
                    })
                    .collect(),
                functions,
            }
        })
        .collect()
}

fn print_json(schema: &str, body: serde_json::Value) {
    let mut value = serde_json::json!({"ok": true, "schema": schema});
    if let (Some(object), Some(extra)) = (value.as_object_mut(), body.as_object()) {
        for (key, item) in extra {
            object.insert(key.clone(), item.clone());
        }
    }
    println!("{value}");
}

pub(crate) fn lsp_modules() -> &'static serde_json::Value {
    static MODULES: std::sync::LazyLock<serde_json::Value> =
        std::sync::LazyLock::new(|| serde_json::json!(catalog()));
    &MODULES
}

pub(crate) fn print_stdlib(json: bool) {
    let modules = catalog();
    if json {
        print_json(
            "blasto.stdlib.v1",
            serde_json::json!({ "modules": modules }),
        );
        return;
    }
    println!("# Standard library\n");
    for module in modules {
        println!("## {}\n", module.name);
        println!("{}\n", module.summary);
        println!("Example: `{}`\n", module.example);
        println!(
            "Native: {}. Workers: {}. WASI: no. Browser: no.\n",
            yes(module.targets.native),
            yes(module.targets.workers)
        );
        for function in module.functions {
            println!("- `{}` — {}", function.signature, function.description);
            println!("  Example: `{}`", function.example);
        }
        println!();
    }
}

pub(crate) fn print_cli(json: bool) {
    if json {
        print_json("blasto.cli.v1", serde_json::json!({ "commands": CLI }));
        return;
    }
    println!("# Compiler commands\n");
    for command in CLI {
        println!("- `{}` — {}", command.command, command.summary);
        for example in command.examples {
            println!("  Example: `{example}`");
        }
    }
}

pub(crate) fn print_errors(json: bool) {
    if json {
        print_json("blasto.errors.v1", serde_json::json!({ "errors": ERRORS }));
        return;
    }
    println!("# Error codes\n");
    for error in ERRORS {
        println!("- `{}` — {}", error.code, error.description);
        println!("  Example: `{}`", error.example);
    }
}

pub(crate) fn print_reference(json: bool) {
    if json {
        let builtins: serde_json::Value =
            serde_json::from_str(&builtins_json()).expect("builtins catalog");
        print_json(
            "blasto.reference.v1",
            serde_json::json!({
                "builtins": builtins["functions"],
                "modules": catalog(),
                "commands": CLI,
                "errors": ERRORS,
            }),
        );
        return;
    }
    crate::builtins::print_catalog(false);
    print_stdlib(false);
    print_cli(false);
    print_errors(false);
}

fn builtins_json() -> String {
    let functions = crate::builtins::catalog_json();
    format!(r#"{{"ok":true,"schema":"blasto.builtins.v1","functions":{functions}}}"#)
}

fn yes(value: bool) -> &'static str {
    if value {
        "yes"
    } else {
        "no"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_registered_function_and_option_has_docs() {
        for module in super::super::modules() {
            let summary = MODULES
                .iter()
                .find(|(name, _)| *name == module.name)
                .map(|(_, summary)| *summary)
                .unwrap_or("");
            assert!(!summary.is_empty(), "missing summary for {}", module.name);
            assert!(
                !module.functions.is_empty(),
                "missing functions for {}",
                module.name
            );
            for function in module.functions {
                let note = note(module.name, function.name);
                assert!(
                    !note.description.is_empty(),
                    "missing description for blasto:{}.{}",
                    module.name,
                    function.name
                );
                assert!(
                    !note.example.is_empty(),
                    "missing example for blasto:{}.{}",
                    module.name,
                    function.name
                );
                assert!(note.example.contains(function.name) || note.example.contains('('));
            }
            for option in module.options {
                assert_ne!(
                    option_note(module.name, option.name),
                    "Checked option for this module."
                );
            }
        }
        for module in catalog() {
            assert!(
                !module.summary.is_empty(),
                "empty summary for {}",
                module.name
            );
            assert!(
                !module.example.is_empty(),
                "empty example for {}",
                module.name
            );
            for function in &module.functions {
                assert!(
                    !function.description.is_empty(),
                    "empty description for {}.{}",
                    module.name,
                    function.name
                );
                assert!(
                    !function.example.is_empty(),
                    "empty example for {}.{}",
                    module.name,
                    function.name
                );
            }
        }
        assert_eq!(
            catalog()
                .iter()
                .map(|module| module.functions.len())
                .sum::<usize>(),
            NOTES.len()
        );
    }

    #[test]
    fn every_cli_command_and_error_has_docs_and_examples() {
        assert!(CLI.len() >= 40, "CLI catalog is missing commands");
        let mut seen = std::collections::HashSet::new();
        for command in CLI {
            assert!(!command.command.is_empty());
            assert!(
                !command.summary.is_empty(),
                "missing summary for {}",
                command.command
            );
            assert!(
                !command.category.is_empty(),
                "missing category for {}",
                command.command
            );
            assert!(
                !command.examples.is_empty(),
                "missing examples for {}",
                command.command
            );
            assert!(
                seen.insert(command.command),
                "duplicate CLI command {}",
                command.command
            );
            for example in command.examples {
                assert!(
                    example.starts_with("blasto"),
                    "example for {} must be a blasto command",
                    command.command
                );
            }
            for flag in command.flags {
                assert!(!flag.name.is_empty());
                assert!(
                    !flag.description.is_empty(),
                    "missing description for {} {}",
                    command.command,
                    flag.name
                );
            }
        }

        let catalog_text = CLI
            .iter()
            .flat_map(|command| {
                std::iter::once(command.command)
                    .chain(command.examples.iter().copied())
                    .chain(command.flags.iter().map(|flag| flag.name))
            })
            .collect::<Vec<_>>()
            .join("\n");
        for line in crate::HELP.lines() {
            let line = line.trim();
            let Some(rest) = line.strip_prefix("blasto ") else {
                continue;
            };
            let token = rest.split_whitespace().next().unwrap_or("");
            if token.is_empty() || token.starts_with('<') || token.starts_with('[') {
                continue;
            }
            assert!(
                catalog_text.contains(token)
                    || CLI.iter().any(|command| command.command.contains(token)),
                "help command {token:?} is missing from blasto doc --cli"
            );
        }
        for needed in [
            "spec check",
            "spec describe",
            "spec ask",
            "--against",
            "--plan",
            "--results",
            "--proposal",
            "--compare",
            "--also",
            "--language",
            "--out",
            "--ai",
            "--question",
            "d1",
            "diff",
            "import php",
            "connect github",
            "connect ai",
            "alerts",
            "doctor",
            "--target=cloudflare-workers",
            "--suggest",
            "--save-as",
            "--expect-get",
            "--coverage",
            "--doc",
            "--isolate",
            "--extra-tests",
            "--emit=bin",
            "--emit=asm",
            "--emit=rust",
            "--emit=server",
            "--emit=cgi",
            "--emit=worker",
            "--emit=worker-module",
            "--emit=browser",
            "--live-hotfix",
            "--threads",
            "--watch-ms",
            "--save",
            "--check",
            "--find",
            "--source",
            "--notes",
            "--agent",
            "--builtins",
            "--stdlib",
            "--cli",
            "--errors",
            "--reference",
            "--affected",
            "--openapi",
            "--read-prompt",
            "explore",
            "suggest-tests",
            "fix",
            "generate",
            "propose",
            "replay",
            "--licenses",
            "--help",
            "--version",
        ] {
            assert!(
                catalog_text.contains(needed),
                "CLI catalog is missing {needed}"
            );
        }

        for error in ERRORS {
            assert!(!error.code.is_empty());
            assert!(
                !error.description.is_empty(),
                "missing description for {}",
                error.code
            );
            assert!(
                !error.example.is_empty(),
                "missing example for {}",
                error.code
            );
            assert!(error.example.starts_with("blasto"));
        }
    }
}
