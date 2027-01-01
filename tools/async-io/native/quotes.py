"""Read one bounded batch of prices from a connected, nonblocking stream."""
import asyncio
from inspect import isawaitable
import re
from socket import socket

ROW = re.compile(rb"(0|[1-9][0-9]{0,9}),(0|[1-9][0-9]{0,2})")
MAX_ROWS = 64
MAX_LINE = 14  # 4294967295,100


async def quote_batch(stream: socket, price, *, progress=None) -> int:
    """Own the socket, await each update and return a total only after END and clean EOF."""
    with stream:
        stream.setblocking(False)
        loop = asyncio.get_running_loop()
        pending = bytearray()
        count = total = 0
        ended = False
        while chunk := await loop.sock_recv(stream, 256):
            for byte in chunk:
                if ended:
                    raise ValueError("Unexpected data after END")
                if byte != 10:
                    if len(pending) >= MAX_LINE:
                        raise ValueError("Price line too long")
                    pending.append(byte)
                    continue
                if pending == b"END":
                    ended = True
                    continue
                if count == MAX_ROWS:
                    raise ValueError("Too many prices")
                match = ROW.fullmatch(pending)
                if not match:
                    raise ValueError("Expected cents,discount")
                original, discount = map(int, match.groups())
                pending.clear()
                total += price.cents(original, discount)
                count += 1
                if progress is not None:
                    update = progress(total)
                    if isawaitable(update):
                        await update
                # Yield even when several rows arrived in a single read.
                await asyncio.sleep(0)
        if not ended or not count:
            raise ValueError("Expected at least one price and a final END line")
        return total
