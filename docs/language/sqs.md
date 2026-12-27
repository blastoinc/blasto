# Amazon SQS

**Source preview.** Your café puts each order on an Amazon SQS queue. This program sends one message. [`blasto:aws`](aws.md) can also send a message. This module adds receive and delete. Both work in a Worker.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Send an order

Save this program as `order.blasto`.

```text
import { send } from "blasto:sqs";

function main(): void {
    console.log(send("https://sqs.us-east-1.amazonaws.com/123/orders", "Tea"));
}
```

```sh
target/release/blasto build order.blasto -o order
export AWS_ACCESS_KEY_ID='your-key-id'
export AWS_SECRET_ACCESS_KEY='your-secret'
./order
```

It prints the ID that Amazon gave the message. No AI is involved.

The address of the queue already names its region. A temporary key also needs `AWS_SESSION_TOKEN`. Without these variables, a native program looks for your sign-in in the [other standard places](aws.md#sign-in-without-a-key-in-the-code). A Worker needs the variables.

For a local test, set `SQS_ENDPOINT_URL` to the address of a stand-in server.

## Run any SQS action

`run` takes the name of an action and its fields as JSON. It returns the reply as JSON. This one makes a queue.

```text
run("CreateQueue", "{\"QueueName\":\"orders\"}")
```

Find each action and its fields in the [SQS guide](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_Operations.html). Use `run` for a FIFO queue too, since `SendMessage` needs a `MessageGroupId` there. If the fields hold no `QueueUrl`, set `AWS_REGION`.

A queue can deliver a message more than once. Write the program that reads it so a repeat does no harm.

## Function reference

| Function | Result |
| --- | --- |
| `send(queue, message)` | The message ID. |
| `receive(queue)` | One waiting message as JSON with `body` and `receipt`. It fails if there is none. |
| `delete(queue, receipt)` | `OK` when the message is gone. |
| `run(action, input)` | The reply of any SQS action as JSON, or `OK` if it is empty. |

Every input is a string. Every function accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `urlEnv` | The region in the address of the queue, then `"AWS_REGION"` | The variable with the region. |
| `restEnv` | `"SQS_ENDPOINT_URL"` | The variable with another address, for a test. |
| `maxRetries` | `2`, or `0` for `run` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |
