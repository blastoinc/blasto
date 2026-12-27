# blasto:elevenlabs

Call ElevenLabs from a Blasto program.

Example: `textToSpeech("123", "{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## textToSpeech

`textToSpeech(id: string, json: string): string`

Turn text into speech with ElevenLabs and return the audio as base64.

Example: `textToSpeech("123", "{}")`

## listVoices

`listVoices(): string`

List voices on ElevenLabs and return the reply as text.

Example: `listVoices()`

## getVoice

`getVoice(id: string): string`

Read voice on ElevenLabs and return the reply as text.

Example: `getVoice("123")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of ElevenLabs with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of ElevenLabs with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
