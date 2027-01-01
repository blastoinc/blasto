"""Load one native library per process so the caller can replace it on Windows."""
from pathlib import Path
import runpy
import sys


# Load the same binding as the desktop app, without importing Tkinter.
binding = Path(__file__).resolve().parents[2] / "desktop/blasto_price.py"
Price = runpy.run_path(str(binding))["Price"]


def expect(error, call, *args):
    try:
        call(*args)
    except error:
        return
    raise AssertionError(f"Expected {error.__name__} for {args}")


def check_prices(price):
    for original in (0, 1, 99, 100, 101, 2**32 - 1):
        for percent in range(101):
            expected = original - (original * percent + 99) // 100
            if price.cents(original, percent) != expected:
                raise AssertionError(f"Wrong price for {original} cents at {percent}%")
    for amount in (-1, 2**32, 2**64 + 500, -(2**64)):
        expect(ValueError, price.cents, amount, 0)
    for pct in (-1, 101, 256, 2**64 + 20):
        expect(ValueError, price.cents, 500, pct)
    for invalid in (True, 1.0, "2", None):
        expect(TypeError, price.cents, invalid, 0)
        expect(TypeError, price.cents, 500, invalid)
    if price.cents(500, 20) != 400:
        raise AssertionError("Call after bad input failed")


def check_errors(fake):
    for status, error in [(1, RuntimeError), (2, ValueError), (3, ArithmeticError), (99, RuntimeError)]:
        expect(error, fake.cents, status, 0)


if __name__ == "__main__":
    _, folder, mode = sys.argv
    if mode == "missing":
        expect(RuntimeError, Price, folder)
    elif mode == "prices":
        check_prices(Price(folder))
    elif mode == "errors":
        check_errors(Price(folder))
    else:
        raise ValueError("Unknown price check")
