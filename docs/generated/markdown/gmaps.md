# blasto:gmaps

Call Google Maps from a Blasto program.

Example: `geocode("1 Main St")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## geocode

`geocode(address: string): string`

Look up items on Google Maps and return the reply as text.

Example: `geocode("1 Main St")`

## reverseGeocode

`reverseGeocode(latlng: string): string`

Look up the address of a map point with Google Maps and return the reply as text.

Example: `reverseGeocode("43.1,-77.4")`

## directions

`directions(origin: string, destination: string): string`

Call directions on Google Maps and return the reply as text.

Example: `directions("Rochester", "Buffalo")`

## distanceMatrix

`distanceMatrix(origins: string, destinations: string): string`

Call distanceMatrix on Google Maps and return the reply as text.

Example: `distanceMatrix("Rochester", "Buffalo")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Maps with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Maps with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`
