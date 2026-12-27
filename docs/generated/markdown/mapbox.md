# blasto:mapbox

Call Mapbox from a Blasto program.

Example: `geocode("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## geocode

`geocode(id: string): string`

Look up items on Mapbox and return the reply as text.

Example: `geocode("123")`

## reverseGeocode

`reverseGeocode(id: string): string`

Look up the address of a map point with Mapbox and return the reply as text.

Example: `reverseGeocode("123")`

## directions

`directions(id: string): string`

Call directions on Mapbox and return the reply as text.

Example: `directions("123")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Mapbox with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Mapbox with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
