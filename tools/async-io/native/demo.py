"""Let a second customer finish while the first waits for a display."""
import argparse
import asyncio
from pathlib import Path
import runpy
import socket

HERE = Path(__file__).resolve().parent
Price = runpy.run_path(str(HERE.parents[2] / "examples/desktop/blasto_price.py"))["Price"]
quote_batch = runpy.run_path(str(HERE / "quotes.py"))["quote_batch"]


async def order(price, rows, progress=None):
    reader, writer = socket.socketpair()
    with reader, writer:
        writer.setblocking(False)
        await asyncio.get_running_loop().sock_sendall(writer, rows)
        writer.shutdown(socket.SHUT_WR)
        return await quote_batch(reader, price, progress=progress)


async def demo(price, cancel):
    waiting = asyncio.Event()
    resume = asyncio.Event()

    async def display(total):
        print(f"First order is at {total} cents")
        waiting.set()
        await resume.wait()

    async with asyncio.timeout(5):
        async with asyncio.TaskGroup() as group:
            first = group.create_task(order(price, b"500,20\n250,10\nEND\n", display))
            await waiting.wait()
            second = await order(price, b"250,10\nEND\n")
            print(f"Second order totals {second} cents")
            if cancel:
                first.cancel()
            else:
                resume.set()
        if first.cancelled():
            print("First order cancelled.")
        else:
            print(f"First order totals {first.result()} cents")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--kit", type=Path, required=True)
    parser.add_argument("--cancel", action="store_true")
    args = parser.parse_args()
    asyncio.run(demo(Price(args.kit), args.cancel))
