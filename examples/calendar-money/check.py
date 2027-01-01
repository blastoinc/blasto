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


def balances():
    amounts = ["5", "3.63", "-3.63", "-0", "0.01", "-0.01", "21474836.47", "-21474836.48"]
    for index, budget in enumerate(amounts):
        code = ["USD", "GBP", "EUR"][index % 3]
        for ticket in amounts:
            amount = Decimal(budget) - Decimal(ticket)
            if Decimal("-21474836.48") <= amount <= Decimal("21474836.47"):
                reply = {"balance": f"{code} {amount or Decimal(0):.2f}", "error": ""}
            else:
                reply = {"balance": "", "error": "Decimal out of range."}
            yield [code, budget, code, ticket], reply

    for arguments, reason in [
        (["USD", "5", "EUR", "3.63"], "Different currencies."),
        (["JPY", "5", "JPY", "1"], "Unsupported currency."),
        (["usd", "5", "usd", "1"], "Unsupported currency."),
        (["GBP", "", "GBP", "1"], "Invalid decimal."),
        (["EUR", "2", "EUR", ""], "Invalid decimal."),
        (["USD", "5", "USD", "1.005"], "Invalid decimal."),
        (["USD", "21474836.48", "USD", "1"], "Decimal out of range."),
        (["EUR", "-1", "EUR", "-21474836.49"], "Decimal out of range."),
    ]:
        yield arguments, {"balance": "", "error": reason}


def unit_prices():
    for code, amount in [
        ("USD", "3.13"), ("EUR", "1.25"), ("GBP", "-1.25"), ("USD", "0"),
        ("EUR", "0.01"), ("GBP", "-0.01"), ("USD", "21474836.47"), ("GBP", "-21474836.48"),
    ]:
        for weight in ["0.01", "0.99", "1", "1.25", "1.99", "2", "2.01", "21474836.47"]:
            price = (Decimal(amount) / Decimal(weight)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if Decimal("-21474836.48") <= price <= Decimal("21474836.47"):
                expected = {"price": f"{code} {price or Decimal('0.00')}", "error": ""}
            else:
                expected = {"price": "", "error": "Decimal out of range."}
            yield [code, amount, weight], expected

    for arguments, reason in [
        (["USD", "1", "0"], "Choose a positive weight."),
        (["GBP", "1", "-0.00"], "Choose a positive weight."),
        (["EUR", "1", "-1"], "Choose a positive weight."),
        (["JPY", "1", "1"], "Unsupported currency."),
        (["USD", "", "2"], "Invalid decimal."),
        (["USD", "1", "2.001"], "Invalid decimal."),
        (["GBP", "-21474836.49", "2"], "Decimal out of range."),
        (["EUR", "1", "21474836.48"], "Decimal out of range."),
    ]:
        yield arguments, {"price": "", "error": reason}


def splits():
    # Divide integer cents. Keep the minus sign off zero shares.
    for code, amount in [
        ("USD", "3.63"), ("GBP", "-3.63"), ("EUR", "0.02"), ("GBP", "-0.02"),
        ("USD", "0"), ("EUR", "21474836.47"), ("USD", "-21474836.48"),
    ]:
        total = int(Decimal(amount) * 100)
        for guests in [1, 2, 3, 7, 255]:
            base, extra = divmod(abs(total), guests)
            sign = -1 if total < 0 else 1
            parts = [sign * (base + (i < extra)) for i in range(guests)]
            lines = [f"{code} {Decimal(part) / 100:.2f}" for part in parts]
            yield [code, amount, guests], {"text": "\n".join(lines), "error": ""}

    for arguments, reason in [
        (["USD", "3.63", 0], "Choose at least one guest."),
        (["JPY", "3.63", 2], "Unsupported currency."),
        (["EUR", "", 3], "Invalid decimal."),
        (["USD", "3.633", 2], "Invalid decimal."),
        (["GBP", "-21474836.49", 2], "Decimal out of range."),
        (["USD", "21474836.48", 2], "Decimal out of range."),
    ]:
        yield arguments, {"text": "", "error": reason}


def waits():
    def fields(value):
        return [value.year, value.month, value.day, value.hour, value.minute]

    for now, pickup in [
        (datetime(2028, 3, 1, 0, 20), datetime(2028, 3, 1, 0, 20)),
        (datetime(2028, 3, 1, 0, 25), datetime(2028, 3, 1, 0, 20)),
        (datetime(1900, 2, 28), datetime(1900, 3, 1)),
        (datetime(2000, 2, 28), datetime(2000, 3, 1)),
        (datetime(1, 1, 1), datetime(9999, 12, 31, 23, 59)),
    ]:
        minutes = (pickup - now) // timedelta(minutes=1)
        yield fields(now) + fields(pickup), {"minutes": str(minutes), "error": ""}
        if minutes:
            yield fields(pickup) + fields(now), {"minutes": str(-minutes), "error": ""}

    for start, _ in orders():
        end = start + timedelta(minutes=35)
        yield fields(start) + fields(end), {"minutes": "35", "error": ""}
        yield fields(end) + fields(start), {"minutes": "-35", "error": ""}

    good = [2028, 3, 1, 0, 20]
    for bad in [
        [0, 1, 1, 0, 0], [10000, 1, 1, 0, 0], [2028, 13, 1, 0, 0],
        [1900, 2, 29, 0, 0], [2028, 3, 1, 24, 0], [2028, 3, 1, 0, 60],
    ]:
        for arguments in [bad + good, good + bad]:
            yield arguments, {"minutes": "", "error": "Invalid date or time."}


def form_times():
    for start, _ in orders():
        day, clock = start.isoformat(' ', timespec='minutes').split()
        ready = start + timedelta(minutes=35)
        yield [day, clock], {"ready": ready.isoformat(' ', timespec='minutes'), "error": ""}

    for day in [
        "", "0000-01-01", "1900-02-29", "2028-04-31", "2028-00-01", "2028-01-00",
        "2028-13-01", "10000-01-01", "2028-2-29", "2028/02/29", "2028-02-29 ",
        "2028-02-+1", "20٢8-02-29", "2028-aa-29",
    ]:
        yield [day, "00:00"], {"ready": "", "error": "Invalid date."}
    for clock in ["", "0:30", "12.30", "24:00", "23:60", "09:00:00", "12:30Z", " 1:10", "+1:10", "09:１0"]:
        yield ["2028-02-29", clock], {"ready": "", "error": "Invalid time."}
    yield ["", ""], {"ready": "", "error": "Invalid date."}
    yield ["9999-12-31", "23:25"], {"ready": "", "error": "Date out of range."}


def check_example(folder, name, function, field, cases, script, *extra_exports):
    source = HERE / f"{name}.blasto"
    compile_with("check", source)
    cases = list(cases)
    for flags, suffix in [((), ".exe" if os.name == "nt" else ""), (WASI, ".wasm")]:
        compile_with("test", source, *flags)
        output = folder / (name + suffix)
        compile_with("build", source, "--release", *flags, "-o", output)
        command = [output] if not flags else ["node", "--no-warnings", HERE.parents[1] / "tests" / "wasi.mjs", output]
        for args, expected in cases:
            r = subprocess.run([*command, *map(str, args)], text=True, capture_output=True, timeout=30)
            text, error = expected[field], expected["error"]
            want = (1, "", error + "\n") if error else (0, text + "\n", "")
            if (r.returncode, r.stdout, r.stderr) != want:
                raise AssertionError((r, want))
    print(f"Both commands matched {len(cases)} {name} results and errors.")
    kit = folder / (name + "-browser")
    exports = [arg for name in (function, *extra_exports) for arg in ("--function", name)]
    compile_with("build", source, "--release", "--emit=browser", *exports, "-o", kit)
    subprocess.run(["node", HERE / script, kit], input=json.dumps(cases),
                   text=True, check=True, timeout=60)


def main():
    check_tests()
    with tempfile.TemporaryDirectory(prefix="apple-shop-") as directory:
        check_example(Path(directory), "budget", "remainingBudget", "balance", balances(), "check-budget.mjs")
        check_example(Path(directory), "unit", "unitPrice", "price", unit_prices(), "check-unit.mjs")
        check_example(Path(directory), "form", "pickupTime", "ready", form_times(), "check-form.mjs", "orderBy")
        check_example(Path(directory), "split", "receipt", "text", splits(), "check-shares.mjs")
        check_example(Path(directory), "wait", "pickupWait", "minutes", waits(), "check-waits.mjs")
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
