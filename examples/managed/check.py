"""Test Python, Java and C# callers with one local Linux native price library."""
import argparse
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


HERE = Path(__file__).resolve().parent
EXAMPLES = HERE.parent
MOBILE = EXAMPLES / "mobile"
LIBRARY = "libblasto.so"


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def expect(error, call, *args):
    try:
        call(*args)
    except error:
        return
    raise AssertionError(f"Expected {error.__name__} for {args}")


def python_check(kit, errors):
    # Load the same binding as the desktop app, without importing Tkinter.
    Price = runpy.run_path(str(EXAMPLES / "desktop/blasto_price.py"))["Price"]
    price = Price(kit)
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
    fake = Price(errors)
    for status, error in [(1, RuntimeError), (2, ValueError), (3, ArithmeticError), (99, RuntimeError)]:
        expect(error, fake.cents, status, 0)
    print("Python passed 606 prices, bounds, status mapping and recovery.", flush=True)


def java_check(compiler, kit):
    # The JVM fixture already checks the packaged Price class, JNI and all
    # 606 prices. Compile the documentation example against that same jar.
    run(sys.executable, "-I", MOBILE / "check.py", "--blasto", compiler, "--output", kit)
    java = Path(os.environ["JAVA_HOME"]).resolve() / "bin/java"
    output = subprocess.check_output([
        java, f"-Djava.library.path={kit}", "-cp", kit / "price.jar", HERE / "Example.java"
    ], text=True)
    if output.strip() != "400":
        raise AssertionError("Unexpected Java example output")


def csharp_check(work, kit, errors):
    # Both projects use only SDK libraries. Keep all build artifacts in the
    # temporary tree and use an empty local feed during restore.
    for folder, names in [("dotnet", ["Price.cs", "Blasto.Price.csproj"]),
                          ("tests", ["Check.cs", "Check.csproj"])]:
        (work / folder).mkdir()
        for name in names:
            shutil.copyfile(HERE / folder / name, work / folder / name)
    app = work / "app"
    feed = work / "feed"
    feed.mkdir()
    env = dict(os.environ, DOTNET_CLI_TELEMETRY_OPTOUT="1", DOTNET_GENERATE_ASPNET_CERTIFICATE="false",
               DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE="true")
    run("dotnet", "build", "tests/Check.csproj", "-c", "Release", "--source", feed,
        "-o", app, cwd=work, env=env)
    exe = app / "Check.dll"
    native = app / "native"
    # The working directory deliberately contains a valid library.
    run("dotnet", exe, "missing", cwd=kit, env=env)
    native.symlink_to(kit, target_is_directory=True)
    run("dotnet", exe, "missing", cwd=kit, env=env)
    native.unlink()
    native.mkdir()
    library = native / LIBRARY
    library.symlink_to(kit / LIBRARY)
    run("dotnet", exe, "missing", cwd=kit, env=env)
    library.unlink()
    shutil.copyfile(kit / LIBRARY, library)
    run("dotnet", exe, cwd=errors, env=env)
    shutil.copyfile(errors / LIBRARY, library)
    run("dotnet", exe, "errors", cwd=kit, env=env)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", type=Path, required=True, help="path to the source-built CLI")
    parser.add_argument("--host", choices=["python", "java", "csharp"], help="check only one host")
    args = parser.parse_args()
    if sys.platform != "linux":
        parser.error("the example targets a Linux host")
    compiler = args.blasto.resolve()
    with TemporaryDirectory(prefix="price callers ") as folder:
        work = Path(folder).resolve()
        kit = work / "kit"
        if args.host in (None, "java"):
            java_check(compiler, kit)
            if args.host == "java":
                return
        else:
            run(compiler, "build", EXAMPLES / "native/price.blasto", "--emit=native",
                "--function", "price", "--release", "-o", kit)
        errors = work / "errors"
        errors.mkdir()
        run("cc", "-std=c11", "-fPIC", "-shared", "-I", kit, MOBILE / "tests/status.c",
            "-o", errors / LIBRARY)
        if args.host in (None, "python"):
            python_check(kit, errors)
        if args.host in (None, "csharp"):
            csharp_check(work, kit, errors)


if __name__ == "__main__":
    main()
