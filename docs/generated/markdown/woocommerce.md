# blasto:woocommerce

List products and read an order from a WooCommerce shop.

Example: `listProducts("tea")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listProducts

`listProducts(query: string): string`

List products that match a search.

Example: `listProducts("tea")`

## getProduct

`getProduct(id: string): string`

Read one product by ID.

Example: `getProduct("prod-1")`

## createProduct

`createProduct(json: string): string`

Create a product from JSON.

Example: `createProduct("{\"title\":\"Tea\"}")`

## updateProduct

`updateProduct(id: string, json: string): string`

Update a product from JSON.

Example: `updateProduct("prod-1", "{\"title\":\"Tea\"}")`

## deleteProduct

`deleteProduct(id: string): string`

Delete a product.

Example: `deleteProduct("prod-1")`

## listOrders

`listOrders(query: string): string`

List orders that match a search.

Example: `listOrders("open")`

## getOrder

`getOrder(id: string): string`

Read one order by ID.

Example: `getOrder("order-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of WooCommerce with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of WooCommerce with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
