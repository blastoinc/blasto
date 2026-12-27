# blasto:openweather

Call OpenWeather from a Blasto program.

Example: `current("tea")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## current

`current(q: string): string`

Read the current weather from OpenWeather and return the reply as text.

Example: `current("tea")`

## forecast

`forecast(q: string): string`

Read the weather forecast from OpenWeather and return the reply as text.

Example: `forecast("tea")`

## geocode

`geocode(q: string): string`

Look up items on OpenWeather and return the reply as text.

Example: `geocode("tea")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of OpenWeather with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of OpenWeather with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
