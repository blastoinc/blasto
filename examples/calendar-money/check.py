"""Compare two local builds of the apple shop with independent Python calculations."""

from calendar import monthrange
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
import json
import os
from pathlib import Path
import subprocess
import tempfile


HERE = Path(__file__).resolve().parent
CLI = os.environ.get("BLASTO", "blasto")
WASI = ("--target", "wasm32-wasip1")


def compile_with(*args):
    return subprocess.check_output([CLI, *args], text=True, timeout=180)


def check_tests():
    compile_with("spec", "check", HERE / "shop.blastospec")
    for file in ["main.blasto", "checks.blasto"]:
        source = HERE / file
        compile_with("check", source)
        tests = ("test", source, "--coverage", "--json")
        native = json.loads(compile_with(*tests))
        wasm = json.loads(compile_with(*tests, *WASI))
        if native != wasm or not native["ok"] or native["coverage"]["uncovered"]:
            raise AssertionError((native, wasm))
        print(f"{file} passed {native['tests']} tests with matching helper counts.")


def orders():
    # Cross every month end, including the two centuries with different leap rules.
    for month in range(1, 13):
        year = 2000 if month == 2 else 2027
        start = datetime(year, month, monthrange(year, month)[1], 23, 45)
        yield start, "1.25"
    yield datetime(1900, 2, 28, 23, 25), "0.01"
    yield datetime(1, 1, 1), "2"
    yield datetime(2028, 2, 29, 23, 45), "1.25"
    yield datetime(9999, 12, 31, 23, 24), "8589934.38"


def check_command(command):
    def expect(arguments, status, out, err):
        result = subprocess.run([*command, *map(str, arguments)], capture_output=True, text=True, timeout=30)
        if (result.returncode, result.stdout, result.stderr) != (status, out, err):
            raise AssertionError((result, status, out, err))

    for start, weight in orders():
        ready = start + timedelta(minutes=35)
        apples = (Decimal(weight) * Decimal("2.50")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        total = apples + Decimal("0.50")
        ticket = f"USD {total} | Pickup {ready.isoformat(' ', timespec='minutes')}\n"
        expect((start.year, start.month, start.day, start.hour, start.minute, weight), 0, ticket, "")

    for arguments, reason in [
        ((2027, 2, 29, 10, 0, "1"), "Invalid date or time."),
        ((2027, 2, 28, 24, 0, "1"), "Invalid date or time."),
        ((9999, 12, 31, 23, 25, "1"), "Date out of range."),
        ((2028, 3, 1, 10, 0, "0"), "Choose a positive weight."),
        ((2028, 3, 1, 10, 0, "1.234"), "Invalid decimal."),
        ((2028, 3, 1, 10, 0, "8589934.39"), "Decimal out of range."),
    ]:
        expect(arguments, 1, "", reason + "\n")


def main():
    check_tests()
    with tempfile.TemporaryDirectory(prefix="apple-shop-") as directory:
        native = Path(directory) / ("shop.exe" if os.name == "nt" else "shop")
        wasm = Path(directory) / "shop.wasm"
        build = ("build", HERE / "main.blasto", "--release")
        compile_with(*build, "-o", native)
        compile_with(*build, *WASI, "-o", wasm)
        check_command([native])
        check_command(["node", "--no-warnings", HERE.parents[1] / "tests" / "wasi.mjs", wasm])
    print("Native and WASI commands matched 16 tickets and 6 rejections each.")


if __name__ == "__main__":
    main()
