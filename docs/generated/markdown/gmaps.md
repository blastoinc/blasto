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

Ask the older Directions service for a route and return the reply as text. New Google projects should use computeRoutes.

Example: `directions("Rochester", "Buffalo")`

## distanceMatrix

`distanceMatrix(origins: string, destinations: string): string`

Ask the older Distance Matrix service for travel times and return the reply as text. New Google projects should use computeRouteMatrix.

Example: `distanceMatrix("Rochester", "Buffalo")`

## computeRoutes

`computeRoutes(json: string): string`

Find a route between two places. The reply holds the time, distance and line to draw.

Example: `computeRoutes("{}")`

## computeRouteMatrix

`computeRouteMatrix(json: string): string`

Compare travel times between several places and return the reply as text.

Example: `computeRouteMatrix("{}")`

## searchPlaces

`searchPlaces(text: string): string`

Find places that match a few words. The reply holds each ID, name and address.

Example: `searchPlaces("tea in Rochester")`

## getPlace

`getPlace(id: string): string`

Read the name and address of a place by its ID.

Example: `getPlace("abc123")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Maps with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Maps with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
