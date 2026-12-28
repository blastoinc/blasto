# Azure

**Source preview.** Your café keeps today's menu in Azure Blob Storage, a service that stores files online. This program saves the menu there and reads it back. The same module can also send a message to a queue, read a secret and call any other Azure service.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Save a menu

You need an Azure storage account with a container. A container is a named place for files. [Create one](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-quickstart-blobs-portal) first, then use its name instead of `cafe-menu`. Azure may charge for storage and requests.

Save this program as `menu.blasto`.

```text
import { blobGet, blobPut } from "blasto:azure";

function main(): void {
    blobPut("cafe-menu", "today.txt", "Tea 3, Cake 5");
    console.log(blobGet("cafe-menu", "today.txt"));
}
```

Build it. Then give it the name of your storage account and run it. The program also needs [your Azure sign-in](#sign-in-without-a-key-in-the-code).

```sh
target/release/blasto build menu.blasto -o menu
export AZURE_STORAGE_ACCOUNT='cafemenu'
./menu
```

It prints the menu.

```text
Tea 3, Cake 5
```

The first build downloads Rust packages and can take several minutes. No AI is involved.

## Sign in without a key in the code

Blasto never accepts an Azure key in a `.blasto` file. There is no option for one. The program looks for your sign-in when it runs. It uses the first match in this list.

1. **A client secret.** Set `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET`. These belong to an app you registered in Azure.
2. **A workload identity.** Azure Kubernetes Service sets `AZURE_FEDERATED_TOKEN_FILE` and the other variables for you.
3. **A managed identity.** Azure App Service, Functions and Container Apps set `IDENTITY_ENDPOINT` for you. On an Azure virtual machine, set `AZURE_TOKEN_CREDENTIALS` to `ManagedIdentityCredential`. To choose an identity you created yourself, set `AZURE_CLIENT_ID` too.
4. **Your own computer.** Run `az login` with the [Azure command line tool](https://learn.microsoft.com/en-us/cli/azure/authenticate-azure-cli) first. The Azure Developer CLI works too.

Use a managed identity when the program runs on Azure, because it has no secret to look after. A Worker can use [only the first choice](#where-it-runs). Account keys, connection strings and SAS links do not work here.

Signing in is not enough by itself. The identity also needs a role for each service. Owning the storage account does not include reading its files.

| To use | Give the identity this role |
| --- | --- |
| `blobGet`, `blobPut` and `blobDelete` | [Storage Blob Data Contributor](https://learn.microsoft.com/en-us/azure/storage/blobs/assign-azure-role-data-access) |
| `queueSend` | [Storage Queue Data Message Sender](https://learn.microsoft.com/en-us/azure/storage/queues/assign-azure-role-data-access) |
| `getSecret` | [Key Vault Secrets User](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide) |

A new role can take a few minutes to work.

To read the account name from another variable, give the name of that variable.

```text
blobGet("cafe-menu", "today.txt", { accountEnv: "CAFE_ACCOUNT" })
```

The compiler rejects anything that does not look like a variable name and does not repeat it in the error. This check cannot spot every secret, so review your code before you share it.

To try a program against a server on this computer, set `AZURE_STORAGE_BLOB_URL` or `AZURE_STORAGE_QUEUE_URL` to a local address such as `http://127.0.0.1:8080`. Those local storage calls skip credentials, because the Azure SDK requires HTTPS when credentials are present. `AZURE_KEYVAULT_URL` can hold the same kind of address. For `request`, use `AZURE_API_URL`. A local vault call and a local `request` send `Authorization: Bearer local-token`. Any other local HTTP vault is refused. Production still uses the usual Azure HTTPS addresses.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const menu = blobGet("cafe-menu", "today.txt")) {
    console.log(menu);
} else (const reason) {
    console.log(reason);
}
```

If there is no such file, the reason is `no blob has this name in this container`.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`, so you can test your backup.

## Send a message to a queue

A queue holds messages until another program picks them up. `queueSend` puts one in Azure Queue Storage and returns the ID that Azure gave it.

```text
const id = queueSend("orders", "One tea");
```

The queue must already exist in the same storage account. Azure can deliver a message more than once. Write the program that reads it so a repeat does no harm.

Blasto sends your text as it is. An Azure Functions queue trigger expects Base64 text unless you change it. Set `messageEncoding` to `none` in its `host.json` file.

## Read a secret

Key Vault keeps passwords and keys for your programs. `getSecret` returns the current value as text. Tell the program where your vault is.

```sh
export AZURE_KEYVAULT_URL='https://cafe.vault.azure.net'
```

Then give the name of the secret.

```text
const password = getSecret("database-password");
```

To read the address from another variable, add `{ vaultUrlEnv: "CAFE_VAULT" }`. Do not print the secret or put it in a web page.

## Reach the rest of Azure

`request` calls any Azure service with the same sign-in and returns the reply as text. This one lists your subscriptions.

```text
request("GET", "https://management.azure.com/subscriptions?api-version=2022-12-01", "")
```

To send something, put JSON in the body. Some services want another kind of text, which you name in a header. This one saves a price list as a spreadsheet file.

```text
request("PUT", "https://cafemenu.blob.core.windows.net/cafe-menu/prices.csv", "Tea,3", {
    headers: { "Content-Type": "text/csv", "x-ms-blob-type": "BlockBlob" },
})
```

The [guide of each service](https://learn.microsoft.com/en-us/rest/api/azure/) shows its addresses, fields and headers. Only addresses of Microsoft's own services work, so your sign-in never goes to another site. For storage, Blasto adds the version and the time that Azure wants. You can name another version in an `x-ms-version` header.

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

Each Azure service wants a token of its own. Blasto knows the right one for these.

- Azure itself at `management.azure.com`, Microsoft Graph and Azure DevOps
- Blobs, files, queues, tables and Data Lake
- Key Vault, App Configuration, Service Bus and Event Grid
- Azure OpenAI, Azure AI services and AI Search
- Azure Monitor, Data Explorer, Synapse, Databricks, Batch, Digital Twins and Communication Services

For these, name the token in the `scope` option. The guide of the service shows it, and it often ends with `/.default`.

- Cosmos DB, Microsoft Foundry and Managed HSM
- SignalR, Web PubSub, Power BI and Fabric
- Event Hubs, which shares its address with Service Bus and uses `https://eventhubs.azure.net/.default`

```text
request("GET", "https://cafe.servicebus.windows.net/orders", "", { scope: "https://eventhubs.azure.net/.default" })
```

These calls can change, delete or buy anything your identity may. Never let a visitor choose the address.

## Where it runs

Use this module in a native program, a native server or a [Cloudflare Worker](worker.md). The same `menu.blasto` works in all three.

A Worker cannot use `az login` or a managed identity, so it needs a client secret. [Register an app in Azure](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app), create a client secret for it and give it the roles above. Then build the program and save the secret.

```sh
target/release/blasto build menu.blasto --emit=worker-module -o menu
wrangler secret put AZURE_CLIENT_SECRET
```

Save the other three as plain settings. Then pass the ones that the calls need.

```js
import program from './menu/program.wasm'
import { run } from './menu/host.mjs'

export default {
  async fetch(request, env) {
    const { AZURE_STORAGE_ACCOUNT, AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET } = env
    return new Response(await run(program, [], { AZURE_STORAGE_ACCOUNT, AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET }))
  },
}
```

- `host.mjs` calls Azure's REST services with `fetch`. It sends the secret only to Microsoft's sign-in address, and your program never sees it.
- Azure gives the Worker a token that lasts about an hour. Later calls use it again.
- A call tries up to three times when Azure is busy. A message can then arrive twice.

Browser, CGI, assembly and non-desktop `--target` builds do not support these calls. See [where modules work](stdlib.md#where-modules-work).

## Function reference

| Function | Result |
| --- | --- |
| `blobGet(container, blob)` | The text of the file. It fails if there is none. |
| `blobGetBytes(container, blob)` | Any file as base64, up to 16 MiB. It fails if there is none. |
| `blobPut(container, blob, body)` | `OK`. It replaces an older file with the same name. |
| `blobDelete(container, blob)` | `OK`. It fails if there is no such file. |
| `queueSend(queue, message)` | The ID of the message. |
| `getSecret(secretName)` | The current value of the secret. |
| `request(method, url, body)` | The reply of any Azure service as text, or `OK` if it is empty. |
| `requestBytes(method, url, body)` | A file as base64. |
| `requestFull(method, url, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every input is a string. Every function returns a `string` and accepts options in braces at the end. In Azure, a blob is a file inside a container.

| Option | Default | Use |
| --- | --- | --- |
| `accountEnv` | `"AZURE_STORAGE_ACCOUNT"` | The variable with the name of the storage account. For blobs and queues only. |
| `vaultUrlEnv` | `"AZURE_KEYVAULT_URL"` | The variable with the address of the vault. For `getSecret` only. |
| `scope` | The one for the address | What the token of `request` is good for. |
| `headers` | None | Extra headers for `blobPut`, `request`, `requestBytes` and `requestFull`. Never put a key here. |
| `maxRetries` | `0` | How many more times `request` tries a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit of `request` in milliseconds, up to 300,000. A server always stops after 4 seconds. |

## Limits

- `blobGet` returns UTF-8 text up to 1 MiB. `blobPut` marks the file as plain text unless you name another kind. For a photo or PDF, use base64 text and see [Send a file](stdlib.md#send-a-file).
- A queue message holds up to 64 KiB. It cannot be empty or contain control characters, apart from tabs and new lines.
- Blobs and queues work in the public Azure cloud only. `getSecret` also accepts vault addresses from Azure China and Azure Government. For a client secret there, set `AZURE_AUTHORITY_HOST` to the sign-in address of that cloud.
- `blasto:aws` and `blasto:gcp` also have a `getSecret`. Import each one in its own file.
- A call stops after 30 seconds in a native program or a Worker and after 4 seconds in a native server. Finding your sign-in counts too.
- The Azure SDK can try again after a short network problem. A call that ran out of time may still have changed something.

| Reason | What to check |
| --- | --- |
| `missing environment variable AZURE_STORAGE_ACCOUNT` | The variable is set where the program runs. |
| `environment variable NAME must hold the name of a storage account` | Use only the name, such as `cafemenu`, without `https://`. |
| `environment variable NAME must hold an address such as https://cafe.vault.azure.net` | The address of the vault, with nothing after it. |
| `could not load the Azure credentials. Check the AZURE_ variables` | Every variable for your sign-in is set. In a Worker, `AZURE_AUTHORITY_HOST` must be a Microsoft sign-in address. |
| `could not sign in to Azure. Check the Azure credentials` | Run `az login` again, or check that the client secret has not expired. |
| `Azure refused the credentials` | The storage account or vault belongs to the same Azure tenant as your sign-in. |
| `this Azure identity may not do that` | The role of the identity, and the network rules of the account or vault. |
| `no container has this name in this account` | Create the container first. |
| `could not connect to Azure` | The network, and the spelling of the account name. |
| `name the scope of this service in the scope option` | Blasto does not know which token this service wants. Its guide names the scope. |
| `Azure has nothing at this address` | The address and the names in it. |
| `Azure took too long to answer` | The network. The program may also be waiting for a sign-in that is not there. |

Reasons never include the name of a file, a message, a secret or a credential.
