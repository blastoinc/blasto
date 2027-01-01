"""Run the mobile test sources against real Linux libraries, optionally checking an Android build."""
import argparse
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
import zipfile


HERE = Path(__file__).resolve().parent
MOBILE = HERE.parent
PROJECT = runpy.run_path(str(HERE / "prepare.py"))
BUILDER = runpy.run_path(str(MOBILE / "package.py"))


def run(*command):
    subprocess.run(command, check=True, timeout=120)


def android_jar(work, package, readelf):
    # Use the actual AAR contents, including the ABI paths Gradle will see.
    jar = work / "classes.jar"
    with zipfile.ZipFile(package) as aar:
        jar.write_bytes(aar.read("classes.jar"))
        for abi, (_, machine) in BUILDER["ANDROID"].items():
            library = work / f"{abi}.so"
            library.write_bytes(aar.read(f"jni/{abi}/libblasto_price.so"))
            BUILDER["check_android"](library, machine, readelf)
            print(abi, "packaged JNI library passed.", flush=True)
    return jar


def java_tests(work, kit, junit, hamcrest, android_cli):
    project = work / "android"
    package = PROJECT["stage"]("android", project)
    assert package == project / "libs/price.aar"
    manifest = ElementTree.parse(project / "src/main/AndroidManifest.xml")
    assert not manifest.findall("uses-permission")
    src = project / PROJECT["JAVA"]
    java = Path(os.environ["JAVA_HOME"]) / "bin/java"
    classes = work / "classes"
    classes.mkdir()
    jar = kit / "price.jar"
    if android_cli:
        run(sys.executable, "-I", MOBILE / "package.py", "android", "--blasto", android_cli,
            "--output", package)
        tools, _ = BUILDER["android_tools"]()
        jar = android_jar(work, package, tools / "llvm-readelf")
        print("Testing the AAR Java class with the Linux JNI library.", flush=True)
    path = os.pathsep.join(str(p) for p in [jar, junit, hamcrest])
    run(java, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-source", "8", "-target", "8",
        "-Xlint:-options", "-classpath", path, "-d", classes, src / "PriceCheck.java",
        src / "PriceBridgeTest.java")
    run(java, "-Xcheck:jni", f"-Djava.library.path={kit}", "-cp", path + os.pathsep + str(classes),
        "org.junit.runner.JUnitCore", "dev.blasto.validation.PriceBridgeTest")


def swift_tests(work, kit):
    project = work / "ios"
    package = PROJECT["stage"]("ios", project)
    manifest = json.loads(subprocess.check_output(
        ["swift", "package", "--package-path", project, "--config-path", work / "config",
         "--security-path", work / "security", "--cache-path", work / "cache", "dump-package"],
        timeout=120))
    targets = {item["name"]: item for item in manifest["targets"]}
    assert targets["BlastoPrice"]["type"] == "binary"
    assert targets["BlastoPrice"]["path"] == package.name
    assert targets["PriceValidationTests"]["type"] == "test"

    # Import the same C module as the XCFramework. The host links libblasto.so.
    module = BUILDER["MODULE"]
    (kit / "module.modulemap").write_text(module, encoding="utf-8")
    compiler = ["swiftc", "-module-cache-path", work / "modules", "-I", kit, "-L", kit,
                "-lblasto", "-Xlinker", "-rpath", "-Xlinker", kit]
    run(*compiler, "-emit-module", "-enable-testing", "-module-name", "PriceValidation",
        "-emit-module-path", kit / "PriceValidation.swiftmodule", "-emit-library",
        project / PROJECT["SWIFT"], "-o", kit / "libPriceValidation.so")
    main = work / "main.swift"
    main.write_text(
        'import XCTest\nXCTMain([testCase([("testPricesBoundsAndRecovery", '
        'PriceBridgeTests.testPricesBoundsAndRecovery)])])\n', encoding="utf-8")
    executable = work / "swift-check"
    run(*compiler, "-lPriceValidation", project / PROJECT["XCTEST"], main, "-o", executable)
    run(executable)


def archive_tests(cli, work, kit):
    # These are Rust static archives, before JNI or Xcode links the final app.
    for triple, cpu in (
        ("aarch64-linux-android", "elf64-littleaarch64"),
        ("x86_64-linux-android", "elf64-x86-64"),
        ("aarch64-apple-ios", "mach-o arm64"),
        ("aarch64-apple-ios-sim", "mach-o arm64"),
        ("x86_64-apple-ios", "mach-o 64-bit x86-64"),
    ):
        archive, header = BUILDER["target"](cli, work, triple)
        assert header == (kit / "blasto.h").read_bytes(), triple
        symbols = subprocess.check_output(["llvm-objdump", "--syms", archive], text=True)
        assert "file format " + cpu in symbols, triple
        assert re.search(r"\bg\s+F\s+.*\s_?" + BUILDER["SYMBOL"] + "$", symbols, re.M), triple
        if cpu == "mach-o arm64":
            details = subprocess.check_output(
                ["llvm-objdump", "--macho", "--private-headers", archive], text=True)
            simulator = re.search(r"platform\s+iossimulator", details, re.I)
            assert bool(simulator) == triple.endswith("-sim"), triple
        print(triple, "static price archive passed.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", type=Path, required=True)
    parser.add_argument("--junit", type=Path, required=True, help="local JUnit 4.13.2 jar")
    parser.add_argument("--hamcrest", type=Path, required=True, help="local Hamcrest jar")
    parser.add_argument("--archives", action="store_true",
                        help="also inspect the five static archives with llvm-objdump")
    parser.add_argument("--android-aar", action="store_true",
                        help="build and check the Android AAR with the NDK, run its Java code on Linux")
    args = parser.parse_args()
    if sys.platform != "linux":
        parser.error("this host check uses the Linux JNI package")
    with TemporaryDirectory(prefix="price validation ") as temp:
        work = Path(temp)
        kit = work / "kit"
        run(sys.executable, "-I", MOBILE / "check.py", "--blasto", args.blasto.resolve(),
            "--output", kit)
        java_tests(work, kit, args.junit.resolve(), args.hamcrest.resolve(),
                   args.blasto.resolve() if args.android_aar else None)
        swift_tests(work, kit)
        if args.archives:
            archive_tests(args.blasto.resolve(), work, kit)
    print("Linux JUnit and XCTest passed. Android and iOS were not run.")


if __name__ == "__main__":
    main()
