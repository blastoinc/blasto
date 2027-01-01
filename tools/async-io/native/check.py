"""Exercise live socket reads with the source-built Linux library."""
import argparse
import asyncio
from pathlib import Path
import runpy
import socket
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
EXAMPLES = HERE.parents[2] / "examples"
Price = runpy.run_path(str(EXAMPLES / "desktop/blasto_price.py"))["Price"]
quote_batch = runpy.run_path(str(HERE / "quotes.py"))["quote_batch"]


class Quotes(unittest.IsolatedAsyncioTestCase):
    def pair(self):
        reader, writer = socket.socketpair()
        self.addCleanup(reader.close)
        self.addCleanup(writer.close)
        writer.setblocking(False)
        return reader, writer

    async def batch(self, data, *, progress=None):
        reader, writer = self.pair()
        await asyncio.get_running_loop().sock_sendall(writer, data)
        writer.shutdown(socket.SHUT_WR)
        try:
            return await asyncio.wait_for(quote_batch(reader, self.price, progress=progress), 5)
        finally:
            self.assertEqual(reader.fileno(), -1)

    async def test_split_and_combined_prices(self):
        reader, writer = self.pair()
        loop = asyncio.get_running_loop()
        subtotals = []
        started = asyncio.Event()

        def report(total):
            subtotals.append(total)
            started.set()

        async with asyncio.timeout(5):
            async with asyncio.TaskGroup() as group:
                task = group.create_task(quote_batch(reader, self.price, progress=report))
                await loop.sock_sendall(writer, b"500,20\n25")
                await started.wait()
                self.assertFalse(task.done())
                await loop.sock_sendall(writer, b"0,10\n100,100\nEND\n")
                writer.shutdown(socket.SHUT_WR)
            self.assertEqual(subtotals, [400, 625, 625])
            self.assertEqual(task.result(), 625)
            self.assertEqual(await loop.sock_recv(writer, 1), b"")

    async def test_wait_for_each_subtotal_even_in_one_read(self):
        updates = []
        first = asyncio.Event()
        resume = asyncio.Event()

        async def show(total):
            updates.append(total)
            first.set()
            await resume.wait()

        async with asyncio.timeout(5):
            async with asyncio.TaskGroup() as group:
                order = group.create_task(self.batch(b"500,20\n250,10\nEND\n", progress=show))
                await first.wait()
                self.assertEqual(await self.batch(b"250,10\nEND\n"), 225)
                self.assertEqual(updates, [400])
                self.assertFalse(order.done())
                resume.set()
            self.assertEqual(order.result(), 625)
            self.assertEqual(updates, [400, 625])

    async def test_cancel_during_progress_closes_reader(self):
        reader, writer = self.pair()
        loop = asyncio.get_running_loop()
        pending = loop.create_future()
        started = asyncio.Event()

        def show(total):
            self.assertEqual(total, 400)
            started.set()
            return pending

        async with asyncio.timeout(5):
            async with asyncio.TaskGroup() as group:
                order = group.create_task(quote_batch(reader, self.price, progress=show))
                await loop.sock_sendall(writer, b"500,20\n")
                await started.wait()
                order.cancel()
            self.assertTrue(order.cancelled())
            self.assertTrue(pending.cancelled())
            self.assertEqual(reader.fileno(), -1)
            self.assertEqual(await loop.sock_recv(writer, 1), b"")

    async def test_deadline_during_progress_discards_the_order(self):
        reader, writer = self.pair()
        loop = asyncio.get_running_loop()
        updates = []

        async def show(total):
            updates.append(total)
            deadline.reschedule(loop.time())
            await asyncio.Event().wait()

        async with asyncio.timeout(5):
            await loop.sock_sendall(writer, b"500,20\n250,10\nEND\n")
            writer.shutdown(socket.SHUT_WR)
            with self.assertRaises(TimeoutError):
                async with asyncio.timeout(None) as deadline:
                    await quote_batch(reader, self.price, progress=show)
            self.assertEqual(updates, [400])
            self.assertEqual(reader.fileno(), -1)

    async def test_progress_failure_stops_a_complete_order(self):
        updates = []

        async def show(total):
            updates.append(total)
            await asyncio.sleep(0)
            raise RuntimeError("Display disconnected")

        with self.assertRaisesRegex(RuntimeError, "Display disconnected"):
            await self.batch(b"500,20\n250,10\nEND\n", progress=show)
        self.assertEqual(updates, [400])

    async def test_other_batch_finishes_while_first_is_waiting(self):
        reader, writer = self.pair()
        loop = asyncio.get_running_loop()
        started = asyncio.Event()
        async with asyncio.timeout(5):
            async with asyncio.TaskGroup() as group:
                slow = group.create_task(quote_batch(reader, self.price, progress=lambda n: started.set()))
                await loop.sock_sendall(writer, b"500,20\n")
                await started.wait()
                self.assertEqual(await self.batch(b"250,10\nEND\n"), 225)
                self.assertFalse(slow.done())
                slow.cancel()
            self.assertTrue(slow.cancelled())
            self.assertEqual(await loop.sock_recv(writer, 1), b"")

    async def test_deadline_closes_a_partial_read(self):
        reader, writer = self.pair()
        loop = asyncio.get_running_loop()
        await loop.sock_sendall(writer, b"1,0\n5")
        # Expire the deadline only once the reader is running.
        async with asyncio.timeout(5):
            with self.assertRaises(TimeoutError):
                async with asyncio.timeout(None) as deadline:
                    await quote_batch(reader, self.price, progress=lambda n: deadline.reschedule(loop.time()))
            self.assertEqual(await loop.sock_recv(writer, 1), b"")

    async def test_bad_or_incomplete_batch_never_returns_a_total(self):
        for data in [b"", b"END\n", b"1,0\n", b"1,0\nEND", b"1,0\nEND\n1,0\n",
                     b"1,0\n2,", b"-1,0\nEND\n", b"1,01\nEND\n", b"1,101\nEND\n",
                     b"4294967296,0\nEND\n", b"\xff,0\nEND\n", b"1" * 15,
                     b"1,0\n" * 65 + b"END\n"]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                await self.batch(data)
        self.assertEqual(await self.batch(b"0,0\nEND\n"), 0)

    async def test_limits_and_rounding(self):
        self.assertEqual(await self.batch(b"4294967295,100\nEND\n"), 0)
        self.assertEqual(await self.batch(b"4294967295,0\n" * 64 + b"END\n"), 64 * (2**32 - 1))
        self.assertEqual(await self.batch(b"101,20\nEND\n"), 80)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--blasto", type=Path, required=True)
    args = parser.parse_args()
    if sys.platform != "linux":
        parser.error("the example targets Linux")
    with tempfile.TemporaryDirectory(prefix="async prices ") as folder:
        subprocess.run([args.blasto.resolve(), "spec", "check", HERE / "quotes.blastospec"], check=True)
        kit = Path(folder) / "kit"
        subprocess.run([args.blasto.resolve(), "build", EXAMPLES / "native/price.blasto",
                        "--emit=native", "--function", "price", "--release", "-o", kit], check=True)
        Quotes.price = Price(kit)
        unittest.main(argv=[sys.argv[0]], verbosity=2)
