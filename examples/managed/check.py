"""Test Python, Java and C# callers with a local native price library."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


HERE = Path(__file__).resolve().parent
EXAMPLES = HERE.parent
MOBILE = EXAMPLES / "mobile"
LIBRARIES = {"linux": "libblasto.so", "darwin": "libblasto.dylib", "win32": "blasto.dll"}


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def python_check(work, kit, errors):
    native = work / "python"

    def check(mode, cwd):
        run(sys.executable, "-I", HERE / "tests/check_price.py", native, mode, cwd=cwd)

    check_libraries(native, kit, errors, check)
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


def linked_copy(path, target, check, kit):
    try:
        path.symlink_to(target, target_is_directory=target.is_dir())
    except OSError as error:
        if getattr(error, "winerror", None) != 1314:
            raise
        print(f"Skipped {path.name} link check. Windows did not allow creating a link.", flush=True)
        return
    try:
        check("missing", kit)
    finally:
        path.unlink()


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
        "-o", app, "--disable-build-servers", cwd=work, env=env)
    exe = app / "Check.dll"

    def check(mode, cwd):
        args = [] if mode == "prices" else [mode]
        run("dotnet", exe, *args, cwd=cwd, env=env)

    check_libraries(app / "native", kit, errors, check)


def check_libraries(native, kit, errors, check):
    # Each check runs in a fresh process. Windows keeps a loaded DLL in use.
    # The working directory deliberately contains a valid library.
    check("missing", kit)
    linked_copy(native, kit, check, kit)
    native.mkdir()
    name = LIBRARIES[sys.platform]
    library = native / name
    linked_copy(library, kit / name, check, kit)
    # Files for the other hosts must never win, even when loadable.
    for other in LIBRARIES.values():
        if other != name:
            shutil.copyfile(errors / name, native / other)
    check("missing", kit)
    shutil.copyfile(kit / name, library)
    check("prices", errors)
    shutil.copyfile(errors / name, library)
    check("errors", kit)


def build_errors(kit, errors):
    source = MOBILE / "tests/status.c"
    name = LIBRARIES[sys.platform]
    if sys.platform == "win32":
        # Keep the object, import library and DLL in the temporary fixture.
        run("cl", "/nologo", "/std:c11", "/LD", "/I", kit, source, "/Fe:" + name,
            "/link", "/EXPORT:blasto_v1_u32_u8_to_u32_price", cwd=errors)
    else:
        kind = "-dynamiclib" if sys.platform == "darwin" else "-shared"
        run("cc", "-std=c11", "-fPIC", kind, "-I", kit, source, "-o", errors / name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", type=Path, required=True, help="path to the source-built CLI")
    parser.add_argument("--host", choices=["python", "java", "csharp"], help="check only one host")
    args = parser.parse_args()
    if sys.platform not in LIBRARIES:
        parser.error("use Linux, macOS or Windows")
    if sys.platform != "linux" and args.host not in ("python", "csharp"):
        parser.error("use --host python or --host csharp on macOS or Windows")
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
        build_errors(kit, errors)
        if args.host in (None, "python"):
            python_check(work, kit, errors)
        if args.host in (None, "csharp"):
            csharp_check(work, kit, errors)


if __name__ == "__main__":
    main()
