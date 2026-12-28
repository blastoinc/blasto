# blasto:oauth

Let people connect their own accounts, and keep them encrypted.

Example: `start("google", "https://cafe.test/connected", "https://www.googleapis.com/auth/calendar")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## start

`start(service: google | microsoft | slack | github | dropbox | hubspot | notion | airtable | x | shopify | salesforce | quickbooks | linear | discord | asana | calendly | clickup | figma | intercom | linkedin | meta | reddit | spotify | square | tiktok | zendesk | jira | docusign | xero | coinbase, returnUrl: string, scopes: string): string`

Begin a sign-in and return encrypted text to keep with this person's visit.

Example: `start("google", "https://cafe.test/connected", "https://www.googleapis.com/auth/calendar")`

## signInUrl

`signInUrl(pending: string): string`

Return the page where the person signs in.

Example: `signInUrl(pending)`

## finish

`finish(pending: string, query: string): string`

Check the values in the return address and return the connected account as encrypted text.

Example: `finish(pending, query)`

## fresh

`fresh(account: string): string`

Return the account, renewed if its token ends soon. Save the result.

Example: `fresh(account)`

## describe

`describe(account: string): string`

Return the service, scopes, ID and end of an account as JSON, without any token.

Example: `describe(account)`

## signOut

`signOut(account: string): string`

Ask the service to end this account's access.

Example: `signOut(account)`
