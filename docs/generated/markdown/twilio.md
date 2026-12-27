# blasto:twilio

Send texts, make calls, manage numbers and check sign-in codes.

Example: `sendSms("+15555550100", "+15555550101", "Tea is ready")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## sendSms

`sendSms(to: string, from: string, body: string): string`

Send a text message with Twilio.

Example: `sendSms("+15555550100", "+15555550101", "Tea is ready")`

## getMessage

`getMessage(sid: string): string`

Read a Twilio message by SID.

Example: `getMessage("SM123")`

## listMessages

`listMessages(): string`

List recent Twilio messages as JSON.

Example: `listMessages()`

## sendMessage

`sendMessage(fieldsJson: string): string`

Send a text or picture message with the fields you choose.

Example: `sendMessage("{\"To\":\"+15555550100\",\"From\":\"+15555550101\",\"Body\":\"Tea is ready\",\"MediaUrl\":\"https://example.com/tea.jpg\"}")`

## createCall

`createCall(fieldsJson: string): string`

Start a phone call.

Example: `createCall("{\"To\":\"+15555550100\",\"From\":\"+15555550101\",\"Url\":\"https://example.com/call.xml\"}")`

## getCall

`getCall(sid: string): string`

Read a phone call by SID.

Example: `getCall("CA123")`

## updateCall

`updateCall(sid: string, fieldsJson: string): string`

Change or end a phone call.

Example: `updateCall("CA123", "{\"Status\":\"completed\"}")`

## searchNumbers

`searchNumbers(country: string, areaCode: string): string`

List local phone numbers for sale in a country and area code.

Example: `searchNumbers("US", "415")`

## buyNumber

`buyNumber(fieldsJson: string): string`

Buy a phone number. Twilio charges for it.

Example: `buyNumber("{\"PhoneNumber\":\"+15555550101\"}")`

## listNumbers

`listNumbers(): string`

List the phone numbers that you own.

Example: `listNumbers()`

## updateNumber

`updateNumber(sid: string, fieldsJson: string): string`

Change the settings of a phone number.

Example: `updateNumber("PN123", "{\"SmsUrl\":\"https://example.com/texts\"}")`

## releaseNumber

`releaseNumber(sid: string): string`

Give up a phone number.

Example: `releaseNumber("PN123")`

## createMessagingService

`createMessagingService(fieldsJson: string): string`

Create a messaging service that sends from a group of numbers.

Example: `createMessagingService("{\"FriendlyName\":\"Cafe texts\"}")`

## listMessagingServices

`listMessagingServices(): string`

List your messaging services.

Example: `listMessagingServices()`

## addServiceNumber

`addServiceNumber(serviceSid: string, fieldsJson: string): string`

Add a phone number to a messaging service.

Example: `addServiceNumber("MG123", "{\"PhoneNumberSid\":\"PN123\"}")`

## startVerification

`startVerification(serviceSid: string, to: string, channel: string): string`

Send someone a sign-in code with Twilio Verify.

Example: `startVerification("VA123", "+15555550100", "sms")`

## checkVerification

`checkVerification(serviceSid: string, to: string, code: string): string`

Check the code that someone typed.

Example: `checkVerification("VA123", "+15555550100", "123456")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Twilio with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Twilio with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
