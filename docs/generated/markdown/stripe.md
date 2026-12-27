# blasto:stripe

Take card payments, run subscriptions and send invoices with Stripe.

Example: `createCustomer("{\"name\":\"Tea\"}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## createCustomer

`createCustomer(fieldsJson: string): string`

Create a Stripe customer from a JSON object of fields.

Example: `createCustomer("{\"name\":\"Tea\"}")`

## getCustomer

`getCustomer(id: string): string`

Read a Stripe customer by ID.

Example: `getCustomer("cus_tea")`

## createPaymentIntent

`createPaymentIntent(fieldsJson: string): string`

Create a Stripe payment from a JSON object of fields.

Example: `createPaymentIntent("{\"amount\":500,\"currency\":\"usd\"}")`

## getPaymentIntent

`getPaymentIntent(id: string): string`

Read a Stripe payment by ID.

Example: `getPaymentIntent("pi_tea")`

## createRefund

`createRefund(fieldsJson: string): string`

Refund a Stripe payment from a JSON object of fields.

Example: `createRefund("{\"payment_intent\":\"pi_tea\"}")`

## updateCustomer

`updateCustomer(id: string, fieldsJson: string): string`

Change a Stripe customer by ID from a JSON object of fields.

Example: `updateCustomer("cus_tea", "{\"name\":\"Tea\"}")`

## confirmPaymentIntent

`confirmPaymentIntent(id: string, fieldsJson: string): string`

Confirm a Stripe payment by ID.

Example: `confirmPaymentIntent("pi_tea", "{}")`

## capturePaymentIntent

`capturePaymentIntent(id: string, fieldsJson: string): string`

Collect money that an earlier Stripe payment set aside.

Example: `capturePaymentIntent("pi_tea", "{\"amount_to_capture\":500}")`

## cancelPaymentIntent

`cancelPaymentIntent(id: string, fieldsJson: string): string`

Cancel a Stripe payment by ID.

Example: `cancelPaymentIntent("pi_tea", "{}")`

## createSetupIntent

`createSetupIntent(fieldsJson: string): string`

Start saving a card for later from a JSON object of fields.

Example: `createSetupIntent("{\"customer\":\"cus_tea\"}")`

## getSetupIntent

`getSetupIntent(id: string): string`

Read a Stripe setup intent by ID.

Example: `getSetupIntent("seti_tea")`

## getPaymentMethod

`getPaymentMethod(id: string): string`

Read a saved Stripe payment method by ID.

Example: `getPaymentMethod("pm_tea")`

## listPaymentMethods

`listPaymentMethods(id: string): string`

List the payment methods saved for a Stripe customer.

Example: `listPaymentMethods("cus_tea")`

## attachPaymentMethod

`attachPaymentMethod(id: string, fieldsJson: string): string`

Save a payment method for the customer named in the fields.

Example: `attachPaymentMethod("pm_tea", "{\"customer\":\"cus_tea\"}")`

## detachPaymentMethod

`detachPaymentMethod(id: string): string`

Remove a saved payment method from its Stripe customer.

Example: `detachPaymentMethod("pm_tea")`

## createCheckoutSession

`createCheckoutSession(fieldsJson: string): string`

Create a Stripe Checkout page from a JSON object of fields.

Example: `createCheckoutSession("{\"mode\":\"payment\",\"line_items[0][price]\":\"price_tea\",\"line_items[0][quantity]\":1}")`

## getCheckoutSession

`getCheckoutSession(id: string): string`

Read a Stripe Checkout session by ID.

Example: `getCheckoutSession("cs_tea")`

## createPortalSession

`createPortalSession(fieldsJson: string): string`

Create a page where a customer manages their billing.

Example: `createPortalSession("{\"customer\":\"cus_tea\"}")`

## createSubscription

`createSubscription(fieldsJson: string): string`

Start a Stripe subscription from a JSON object of fields.

Example: `createSubscription("{\"customer\":\"cus_tea\",\"items[0][price]\":\"price_tea\"}")`

## getSubscription

`getSubscription(id: string): string`

Read a Stripe subscription by ID.

Example: `getSubscription("sub_tea")`

## updateSubscription

`updateSubscription(id: string, fieldsJson: string): string`

Change a Stripe subscription by ID from a JSON object of fields.

Example: `updateSubscription("sub_tea", "{\"cancel_at_period_end\":true}")`

## cancelSubscription

`cancelSubscription(id: string): string`

End a Stripe subscription now.

Example: `cancelSubscription("sub_tea")`

## createInvoiceItem

`createInvoiceItem(fieldsJson: string): string`

Add a line to a customer's next Stripe invoice.

Example: `createInvoiceItem("{\"customer\":\"cus_tea\",\"amount\":500,\"currency\":\"usd\"}")`

## createInvoice

`createInvoice(fieldsJson: string): string`

Create a draft Stripe invoice from a JSON object of fields.

Example: `createInvoice("{\"customer\":\"cus_tea\"}")`

## getInvoice

`getInvoice(id: string): string`

Read a Stripe invoice by ID.

Example: `getInvoice("in_tea")`

## finalizeInvoice

`finalizeInvoice(id: string): string`

Finish a draft Stripe invoice so it can be paid.

Example: `finalizeInvoice("in_tea")`

## payInvoice

`payInvoice(id: string, fieldsJson: string): string`

Collect payment for a Stripe invoice.

Example: `payInvoice("in_tea", "{}")`

## createTransfer

`createTransfer(fieldsJson: string): string`

Send money to a connected Stripe account.

Example: `createTransfer("{\"amount\":500,\"currency\":\"usd\",\"destination\":\"acct_tea\"}")`

## createConnectionToken

`createConnectionToken(): string`

Create a short-lived token that a Stripe card reader app needs.

Example: `createConnectionToken()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Stripe with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Stripe with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
