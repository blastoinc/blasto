"""Check the Dart price binding and optionally build a Flutter Linux app."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


HERE = Path(__file__).resolve().parent
LIBRARY = "libblasto.so"


def run(*args, cwd):
    subprocess.run(args, cwd=cwd, check=True)


def copy_package(source, dest):
    shutil.copyfile(source / "pubspec.yaml", dest / "pubspec.yaml")
    for name in ("lib", "test"):
        shutil.copytree(source / name, dest / name)


def check_dart(compiler, work):
    kit = work / "kit"
    errors = work / "errors"
    errors.mkdir()
    run(compiler, "build", HERE.parent / "native/price.blasto", "--emit=native",
        "--function", "price", "--release", "-o", kit, cwd=work)
    run("cc", "-std=c11", "-fPIC", "-shared", "-I", kit, HERE.parent / "mobile/tests/status.c",
        "-o", errors / LIBRARY, cwd=work)

    # Keep the package configuration, analyzer files and builds in scratch space.
    copy_package(HERE, work)
    run("dart", "pub", "get", "--offline", cwd=work)
    run("dart", "analyze", "--fatal-infos", "lib", "test", cwd=work)
    run("dart", "run", "test/price.dart", kit, errors, cwd=work)

    # Match a Linux Flutter bundle. A valid library in the working directory
    # must not rescue a missing or linked kit beside the real executable.
    bundle = work / "bundle"
    bundle.mkdir()
    exe = bundle / "price"
    run("dart", "compile", "exe", "test/price.dart", "-o", exe, cwd=work)
    run(exe, "missing", cwd=kit)
    folder = bundle / "lib"
    folder.symlink_to(kit, target_is_directory=True)
    run(exe, "missing", cwd=kit)
    folder.unlink()
    folder.mkdir()
    target = folder / LIBRARY
    target.symlink_to(kit / LIBRARY)
    run(exe, "missing", cwd=kit)
    target.unlink()
    shutil.copyfile(kit / LIBRARY, target)
    run(exe, "bundled", errors, cwd=errors)
    return kit


def check_flutter(kit, work, output):
    app = work / "app"
    app.mkdir()
    copy_package(HERE / "app", app)
    shutil.copyfile(HERE / "app/pubspec.lock", app / "pubspec.lock")
    if output:
        # Use the installed SDK's Linux runner without changing the example.
        run("flutter", "create", "--platforms=linux", "--empty", "--no-pub",
            "--project-name=blasto_sale", "runner", cwd=work)
        shutil.copytree(work / "runner/linux", app / "linux")
    run("flutter", "pub", "get", "--enforce-lockfile", cwd=app)
    run("flutter", "analyze", "--no-pub", cwd=app)
    run("flutter", "test", "--no-pub", f"--dart-define=BLASTO_KIT={kit}", cwd=app)
    if output:
        run("flutter", "build", "linux", "--release", "--no-pub", cwd=app)
        bundle, = (app / "build/linux").glob("*/release/bundle")
        shutil.copyfile(kit / LIBRARY, bundle / "lib" / LIBRARY)
        shutil.copytree(bundle, output)
        print(f"Run {output / 'blasto_sale'} on this Linux desktop.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", type=Path, required=True, help="source-built Blasto CLI")
    parser.add_argument("--flutter", action="store_true", help="also run the Flutter widget tests")
    parser.add_argument("--output", type=Path, help="test Flutter and build a Linux app in a new folder")
    args = parser.parse_args()
    if sys.platform != "linux":
        parser.error("the example targets Linux")
    if args.output and (args.output.exists() or args.output.is_symlink()):
        parser.error("--output must name a new folder")
    with TemporaryDirectory(prefix="blasto-dart-") as temp:
        work = Path(temp).resolve()
        kit = check_dart(args.blasto.resolve(), work)
        if args.flutter or args.output:
            check_flutter(kit, work, args.output)


if __name__ == "__main__":
    main()
