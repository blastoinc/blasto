# AWS

**Source preview.** Your café keeps today's menu in Amazon S3, a service that stores files online. This program saves the menu there and reads it back. The same module can also send a message to a queue, read a secret and call any other AWS service.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Save a menu

You need an AWS account and an S3 bucket. A bucket is a named place for files. [Create one](https://docs.aws.amazon.com/AmazonS3/latest/userguide/create-bucket-overview.html) first, then use its name instead of `cafe-menu`. AWS may charge for storage and requests.

Save this program as `menu.blasto`.

```text
import { s3Get, s3Put } from "blasto:aws";

function main(): void {
    s3Put("cafe-menu", "today.txt", "Tea 3, Cake 5");
    console.log(s3Get("cafe-menu", "today.txt"));
}
```

Build it. Then tell it which region your bucket is in and run it. A region is the group of data centers you picked for the bucket. The program also needs [your AWS sign-in](#sign-in-without-a-key-in-the-code).

```sh
target/release/blasto build menu.blasto -o menu
export AWS_REGION='us-east-1'
./menu
```

It prints the menu.

```text
Tea 3, Cake 5
```

The first build downloads Rust packages and can take several minutes. No AI is involved.

## Sign in without a key in the code

Blasto never accepts an AWS key in a `.blasto` file. There is no option for one. A native program finds your sign-in through the AWS SDK when it runs. It checks these variables first. A Worker checks only these.

| Variable | What it holds |
| --- | --- |
| `AWS_ACCESS_KEY_ID` | The ID of an access key. |
| `AWS_SECRET_ACCESS_KEY` | The secret part of that key. |
| `AWS_SESSION_TOKEN` | A token that comes with a temporary key. |
| `AWS_REGION` | The region, such as `us-east-1`. |

If they are not set, the SDK tries the other [standard places](https://docs.aws.amazon.com/sdkref/latest/guide/standardized-credentials.html). These include the profile saved by the AWS command line tool and the role of a server that runs on AWS. Use a role or a temporary key when you can. Allow only the actions your program needs.

To read the region from another variable, give its name.

```text
s3Get("cafe-menu", "today.txt", { regionEnv: "CAFE_REGION" })
```

The compiler rejects anything that does not look like a variable name and does not repeat it in the error. It also rejects an AWS access key ID in that spot. This check cannot spot every secret, so review your code before you share it.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const menu = s3Get("cafe-menu", "today.txt")) {
    console.log(menu);
} else (const reason) {
    console.log(reason);
}
```

If there is no such file, the reason is `no object is saved under this key`. AWS says `these AWS credentials may not do that` instead when you may not list the files in the bucket.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`, so you can test your backup.

## Send a message to a queue

A queue holds messages until another program picks them up. `sqsSend` puts one in an Amazon SQS queue and returns the ID that AWS gave it.

```text
const id = sqsSend("https://sqs.us-east-1.amazonaws.com/123456789012/orders", "One tea");
```

Use the full address of the queue. You can copy it from the AWS console. It works with standard queues. FIFO queues need extra settings that `sqsSend` does not have.

A standard queue can deliver a message more than once. Write the program that reads it so a repeat does no harm.

## Read a secret

Secrets Manager keeps passwords and keys for your programs. `getSecret` returns the current value as text.

```text
const password = getSecret("cafe/database");
```

Use the name of the secret or its ARN, which is its full AWS name. Do not print the value or put it in a web page.

## Reach the rest of AWS

AWS has hundreds of services. `request` sends a signed request to any of them and returns the reply as text. This one texts a customer with Amazon SNS.

```text
request("POST", "https://sns.REGION.amazonaws.com/", "Action=Publish&Version=2010-03-31&PhoneNumber=%2B15555550100&Message=Your%20tea%20is%20ready", {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
})
```

Write `REGION` and Blasto puts in the region from `AWS_REGION`. The guide of each service shows its address, fields and headers. Many services, such as DynamoDB, want the action in a header.

```text
request("POST", "https://dynamodb.REGION.amazonaws.com/", "{\"TableName\":\"menu\"}", {
    headers: { "X-Amz-Target": "DynamoDB_20120810.DescribeTable", "Content-Type": "application/x-amz-json-1.0" },
})
```

Blasto reads the name of the service from the address and signs with it. Only addresses of Amazon work, so a key never signs a request for another site. If a new service signs with another name, give that name in `signAs`.

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

These calls can change, delete or buy anything your key may. Never let a visitor choose the address.

## Where it runs

Use this module in a native program, a native server or a [Cloudflare Worker](worker.md). The same `menu.blasto` works in all three.

Build it for a Worker with `target/release/blasto build menu.blasto --emit=worker-module -o menu`.

In a Worker, pass the variables that the calls need. Save the two keys and the token with `wrangler secret put`, never in a file you share. Only temporary keys have a token.

```js
import program from './menu/program.wasm'
import { run } from './menu/host.mjs'

export default {
  async fetch(request, env) {
    const { AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN } = env
    const settings = { AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN }
    return new Response(await run(program, [], settings))
  },
}
```

A few things differ in a Worker.

- It needs `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. It cannot use a saved profile or the role of a server. Make a key for this Worker alone and allow only the actions it needs.
- `host.mjs` signs each request with Web Crypto. The keys stay there and are not passed to your calls.
- It cannot use a file name with a part that is only dots, such as `a/../b`.
- It tries up to three times when AWS is busy. It does not try again after a lost connection.

For a local test, set `AWS_ENDPOINT_URL` to the address of a stand-in server. It must use https, or http on this computer.

Browser, CGI, assembly and non-desktop `--target` builds do not support these calls. See [where modules work](stdlib.md#where-modules-work).

## Function reference

| Function | Result |
| --- | --- |
| `s3Get(bucket, key)` | The text of the file. It fails if there is none. |
| `s3GetBytes(bucket, key)` | Any file as base64, up to 16 MiB. It fails if there is none. |
| `s3Put(bucket, key, body)` | `OK`. It replaces an older file with the same key. |
| `s3Delete(bucket, key)` | `OK`, even if there was no such file. |
| `sqsSend(queueUrl, message)` | The ID of the message. |
| `getSecret(secretId)` | The current value of the secret. |
| `request(method, url, body)` | The reply of any AWS service as text, or `OK` if it is empty. |
| `requestBytes(method, url, body)` | A file as base64. |
| `requestFull(method, url, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every input is a string. Every function returns a `string` and accepts options in braces at the end. In S3, a key is the name of a file inside a bucket. It is not a password.

| Option | Default | Use |
| --- | --- | --- |
| `regionEnv` | The SDK looks for `AWS_REGION` first | The variable with the region. |
| `signAs` | The name in the address | The service name for the signature of `request`, `requestBytes` and `requestFull`. |
| `headers` | None | Extra headers for `s3Put`, `request`, `requestBytes` and `requestFull`. Never put a key here. |
| `maxRetries` | `0` | How many more times `request` tries a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit of `request` in milliseconds, up to 300,000. A server always stops after 4 seconds. |

## Limits

- `s3Get` and messages hold UTF-8 text up to 1 MiB. A queue can have a lower limit of its own. `s3Put` marks the file as plain text unless you name another kind. For a photo or PDF, use base64 text and see [Send a file](stdlib.md#send-a-file).
- `getSecret` reads text secrets. It fails for a secret saved as bytes.
- `blasto:gcp` and `blasto:azure` also have a `getSecret`. Import each one in its own file.
- A call stops after 30 seconds in a native program or a Worker and after 4 seconds in a native server. Finding your sign-in counts too.
- The AWS SDK can try again after a short network problem. A call that ran out of time may still have changed something.

| Reason | What to check |
| --- | --- |
| `missing environment variable AWS_REGION` | The region is set where the program runs. |
| `missing environment variable AWS_ACCESS_KEY_ID` | A Worker needs both keys in the settings you pass. |
| `could not sign the request. Check the AWS credentials` | The program can find your sign-in. |
| `AWS refused the credentials` | The key is active and has no typing mistakes. |
| `the AWS credentials have expired` | Get a new temporary key. |
| `these AWS credentials may not do that` | The permissions of the user or role. |
| `the bucket is in another region` | `AWS_REGION` matches the region of the bucket. |
| `could not connect to AWS` | The network, and the spelling of the region. |
| `AWS took too long to answer` | The network. The SDK may also be looking for a sign-in that is not there. |
| `the AWS call failed` | In a small container, install the `ca-certificates` package. The SDK needs it to check that it is talking to AWS. |

Reasons never include a key, a message, a secret or a credential.
