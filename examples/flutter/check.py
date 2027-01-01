"""Check the Dart price binding or prepare the Flutter app for Android, iOS, Linux or the web."""
import argparse
import os
from pathlib import Path
import re
import runpy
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
    # Simulate a symbol supplied by the host. Only the child test process
    # loads the price library built above, from its private kit directory.
    run(exe, "unlinked", cwd=kit)
    subprocess.run([exe, "linked"], cwd=kit, check=True,
                   env={**os.environ, "LD_PRELOAD": "./libblasto.so"})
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


def prepare_app(work):
    app = work / "app"
    app.mkdir()
    copy_package(HERE / "app", app)
    shutil.copyfile(HERE / "app/pubspec.lock", app / "pubspec.lock")
    return app


def mobile_project(work, platform):
    # Keep the path dependency on the Dart package immediately above the app.
    project = work / "sale"
    project.mkdir()
    copy_package(HERE, project)
    app = prepare_app(project)
    run("flutter", "create", f"--platforms={platform}", "--empty", "--no-pub",
        "--project-name=blasto_sale", "runner", cwd=work)
    runner = work / "runner"
    shutil.copytree(runner / platform, app / platform)
    shutil.copyfile(runner / ".metadata", app / ".metadata")
    return app


def prepare_android(compiler, work, output):
    app = mobile_project(work, "android")
    module = app / "android/app"
    build_file = module / "build.gradle.kts"
    if not build_file.is_file():
        sys.exit("Expected the Flutter Android Kotlin template. Use Flutter 3.50.4.")
    (module / "libs").mkdir(exist_ok=True)
    run(sys.executable, "-I", HERE.parent / "mobile/package.py", "android",
        "--blasto", compiler, "--output", module / "libs/price.aar", cwd=work)
    with build_file.open("a", encoding="utf-8") as gradle:
        gradle.write("""
android {
    defaultConfig {
        ndk {
            abiFilters.clear()
            abiFilters.addAll(listOf("arm64-v8a", "x86_64"))
        }
    }
}

dependencies {
    implementation(files("libs/price.aar"))
}
""")
    shutil.copytree(app.parent, output)
    print(f"Prepared {output / 'app'}. No APK was built or installed.")


def prepare_ios(compiler, work, output):
    app = mobile_project(work, "ios")
    ios = app / "ios"
    configs = [ios / "Flutter" / name for name in ("Debug.xcconfig", "Release.xcconfig")]
    if not all(path.is_file() and '#include "Generated.xcconfig"' in path.read_text()
               for path in configs):
        sys.exit("Expected the Flutter iOS build settings. Use Flutter 3.50.4.")

    # Share the archive builder and per-object platform checks with the Swift app.
    builder = runpy.run_path(str(HERE.parent / "mobile/package.py"))
    objdump = ("xcrun", "objdump") if sys.platform == "darwin" else ("llvm-objdump",)
    symbol = "_" + builder["SYMBOL"]
    settings = ["BLASTO_PRICE_TARGET = unsupported"]
    previous = None
    for triple, (cpu, platform) in builder["IOS"].items():
        archive, header = builder["target"](compiler, work, triple)
        if previous is not None and previous != header:
            sys.exit("Apple price headers disagree.")
        previous = header
        count = builder["check_ios_objects"](archive, triple, *objdump)
        symbols = builder["read"](*objdump, "--macho", "--syms", archive)
        if not re.search(r"^\S+\s+g\s+F\s+__TEXT,__text\s+" + symbol + "$", symbols, re.M):
            sys.exit(f"Missing price export for {triple}.")
        folder = ios / "Blasto" / triple
        folder.mkdir(parents=True)
        shutil.move(archive, folder / "libblasto.a")
        sdk = "iphoneos" if platform == "ios" else "iphonesimulator"
        settings.append(f"BLASTO_PRICE_TARGET[sdk={sdk}*][arch={cpu}] = {triple}")
        print(f"{triple} checked {count} Mach-O objects.")

    # Only Dart references the price at run time. Pull it out of the static
    # archive and preserve external names when Xcode strips the executable.
    settings.extend([
        f'OTHER_LDFLAGS = $(inherited) -Wl,-u,{symbol} '
        '"$(SRCROOT)/Blasto/$(BLASTO_PRICE_TARGET)/libblasto.a"',
        "STRIP_STYLE = non-global",
    ])
    (ios / "Flutter/Blasto.xcconfig").write_text("\n".join(settings) + "\n", encoding="utf-8")
    for path in configs:
        with path.open("a", encoding="utf-8") as config:
            config.write('\n#include "Blasto.xcconfig"\n')
    shutil.copytree(app.parent, output)
    print(f"Prepared {output / 'app'}. No iOS app was linked or installed.")


def build_web(compiler, work, output):
    copy_package(HERE, work)
    app = prepare_app(work)
    shutil.copytree(HERE / "app/web", app / "web")
    # Keep both the renderer and text local, even on a fresh browser profile.
    sdk = Path(shutil.which("flutter")).resolve().parents[1]
    fonts = sdk / "bin/cache/artifacts/material_fonts"
    shutil.copyfile(fonts / "Roboto-Regular.ttf", app / "Roboto-Regular.ttf")
    with (app / "pubspec.yaml").open("a", encoding="utf-8") as manifest:
        manifest.write("\n  fonts:\n    - family: Roboto\n      fonts:\n        - asset: Roboto-Regular.ttf\n")
    run("flutter", "pub", "get", "--enforce-lockfile", cwd=app)
    run("flutter", "analyze", "--no-pub", cwd=app)
    run("flutter", "build", "web", "--release", "--no-pub", "--no-web-resources-cdn",
        "--no-wasm-dry-run", cwd=app)
    bundle = app / "build/web"
    shutil.copyfile(fonts / "Roboto_LICENSE.txt", bundle / "Roboto_LICENSE.txt")
    run(compiler, "build", HERE.parent / "native/price.blasto", "--emit=browser",
        "--function", "price", "--release", "-o", bundle / "kit", cwd=work)
    shutil.copytree(bundle, output)
    print(f"Serve {output} on loopback to try the web app.")


def check_flutter(kit, work, output):
    app = prepare_app(work)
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
    parser.add_argument("--android", type=Path, help="prepare an Android project in a new folder")
    parser.add_argument("--ios", type=Path, help="prepare an iOS project in a new folder")
    parser.add_argument("--web", type=Path, help="build the Flutter web app in a new folder")
    args = parser.parse_args()
    if args.ios and (args.android or args.web or args.output or args.flutter):
        parser.error("prepare iOS separately from other platforms")
    if args.android and (args.web or args.output or args.flutter):
        parser.error("prepare Android separately from the web and Linux checks")
    if args.web and (args.output or args.flutter):
        parser.error("run the web build separately from the Linux checks")
    if not (args.ios or args.android or args.web) and sys.platform != "linux":
        parser.error("the desktop checks require Linux")
    destination = args.ios or args.android or args.web or args.output
    if destination and (destination.exists() or destination.is_symlink()):
        parser.error("choose a new output folder")
    with TemporaryDirectory(prefix="blasto-dart-") as temp:
        work = Path(temp).resolve()
        if args.ios:
            try:
                prepare_ios(args.blasto.resolve(), work, args.ios)
            except (OSError, ValueError, subprocess.CalledProcessError) as error:
                sys.exit(f"Could not prepare the iOS project. {error}")
            return
        if args.android:
            prepare_android(args.blasto.resolve(), work, args.android)
            return
        if args.web:
            build_web(args.blasto.resolve(), work, args.web)
            return
        kit = check_dart(args.blasto.resolve(), work)
        if args.flutter or args.output:
            check_flutter(kit, work, args.output)


if __name__ == "__main__":
    main()
