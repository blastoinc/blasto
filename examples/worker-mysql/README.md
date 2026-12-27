# Sell the last cup of tea once

A café keeps its stock in MySQL. One small Blasto program shows what is left. Another sells a cup, and refuses when none are left. Both run in a Cloudflare Worker on your computer. You don't need a Cloudflare account, and no AI is involved.

**Source preview.** This needs a compiler built from this checkout. It is not in a published release yet.

## Two small programs

| Program | What it does | What it prints |
| --- | --- | --- |
| [menu.blasto](menu.blasto) | Lists every drink. | `[{"name":"Coffee","cups":5},{"name":"Tea","cups":1}]` |
| [buy.blasto](buy.blasto) | Takes one cup and saves the sale together. | `Enjoy your Tea` |

## Start a practice database

This needs Docker. If you already run MySQL 8, load [cafe.sql](cafe.sql) into it instead. The password is for practice only.

```sh
cd examples/worker-mysql
docker run --rm --name blasto-cafe -p 127.0.0.1:3306:3306 -e MYSQL_ROOT_PASSWORD=practice mysql:8.4
```

Wait until it says `ready for connections`. Then load the café in a second terminal, from the same folder.

```sh
docker exec -i blasto-cafe mysql -uroot -ppractice < cafe.sql
```

## Build and run

From the project folder, use Rust 1.88+ with Cargo and rustup, a native linker and Node.js 22.19+.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
cd examples/worker-mysql
mkdir build
../../target/release/blasto build menu.blasto --emit=worker-module --release -o build/menu
../../target/release/blasto build buy.blasto --emit=worker-module --release -o build/buy
npx --yes wrangler@4.176.0 dev --local
```

Then buy the last tea twice from another terminal.

```sh
curl http://127.0.0.1:8844/menu
curl -d Tea http://127.0.0.1:8844/buy
curl -d Tea http://127.0.0.1:8844/buy
```

The first buyer sees `Enjoy your Tea`. The second sees `No Tea today: statement 1: changed 0 rows instead of 1`, and no sale is saved.

## How it works

`"changes": 1` in [buy.blasto](buy.blasto) says the first statement must change one row. When the cups run out it changes none, so MySQL undoes the whole list. The drink's name travels as a value, so a visitor cannot add SQL of their own.

Online, the Worker reaches your database through Cloudflare Hyperdrive. Turn its caching off for stock counts. Anyone who can open the page can buy, so add a sign-in check before you put something like this online. See the [MySQL guide](../../docs/language/mysql.md#use-it-in-a-cloudflare-worker).
