"""Check the Dart price binding or prepare the Flutter app for Android, Linux or the web."""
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


def prepare_app(work):
    app = work / "app"
    app.mkdir()
    copy_package(HERE / "app", app)
    shutil.copyfile(HERE / "app/pubspec.lock", app / "pubspec.lock")
    return app


def prepare_android(compiler, work, output):
    # Keep the path dependency on the Dart package immediately above the app.
    project = work / "sale"
    project.mkdir()
    copy_package(HERE, project)
    app = prepare_app(project)
    run("flutter", "create", "--platforms=android", "--empty", "--no-pub",
        "--project-name=blasto_sale", "runner", cwd=work)
    runner = work / "runner"
    shutil.copytree(runner / "android", app / "android")
    shutil.copyfile(runner / ".metadata", app / ".metadata")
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
    shutil.copytree(project, output)
    print(f"Prepared {output / 'app'}. No APK was built or installed.")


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
    parser.add_argument("--web", type=Path, help="build the Flutter web app in a new folder")
    args = parser.parse_args()
    if args.android and (args.web or args.output or args.flutter):
        parser.error("prepare Android separately from the web and Linux checks")
    if args.web and (args.output or args.flutter):
        parser.error("run the web build separately from the Linux checks")
    if not (args.android or args.web) and sys.platform != "linux":
        parser.error("the desktop checks require Linux")
    destination = args.android or args.web or args.output
    if destination and (destination.exists() or destination.is_symlink()):
        parser.error("choose a new output folder")
    with TemporaryDirectory(prefix="blasto-dart-") as temp:
        work = Path(temp).resolve()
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
