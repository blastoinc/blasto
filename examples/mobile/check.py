"""Exercise the native price ABI on the host, with no mobile SDK or network."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import zipfile


HERE = Path(__file__).resolve().parent
NATIVE = HERE.parent / "native"
JVM = HERE / "jvm"
TESTS = HERE / "tests"


def run(*args):
    subprocess.run(args, check=True)


def jvm_check(work, kit, kotlin):
    java_home = os.environ.get("JAVA_HOME")
    if not java_home:
        sys.exit("Set JAVA_HOME to a JDK 17 or newer with JNI headers.")
    jdk = Path(java_home).resolve()
    java = jdk / "bin/java"
    jni = jdk / "include"
    classes = work / "classes"
    classes.mkdir()
    javac = [java, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-source", "8", "-target", "8", "-Xlint:-options"]
    run(*javac, "-h", kit, "-d", classes, JVM / "Price.java")
    with zipfile.ZipFile(kit / "price.jar", "x") as jar:
        name = "dev/blasto/price/Price.class"
        jar.write(classes / name, name)
    shutil.copyfile(JVM / "consumer-rules.pro", kit / "consumer-rules.pro")

    cc = ["cc", "-std=c11", "-fPIC", "-shared", "-Wall", "-Wextra", "-Werror",
          "-Wl,-z,defs", "-I", kit]
    bridge = "libblasto_price.so"
    run(*cc, "-I", jni, "-I", jni / "linux", JVM / "price_jni.c", "-L", kit,
        "-lblasto", "-Wl,-rpath,$ORIGIN", "-o", kit / bridge)
    # Compile and run against the jar alone, outside the adapter class tree.
    checks = work / "checks"
    checks.mkdir()
    run(*javac, "-classpath", kit / "price.jar", "-d", checks, TESTS / "PriceCheck.java")
    path = os.pathsep.join([str(kit / "price.jar"), str(checks)])
    run(java, "-Xcheck:jni", f"-Djava.library.path={kit}", "-cp", path, "PriceCheck")

    # Keep the error fixture out of the kit, even when --output is requested.
    errors = work / "errors"
    errors.mkdir()
    shutil.copyfile(kit / bridge, errors / bridge)
    run(*cc, TESTS / "status.c", "-o", errors / "libblasto.so")
    run(java, "-Xcheck:jni", f"-Djava.library.path={errors}", "-cp", path, "PriceCheck", "errors")

    if kotlin:
        demo = work / "checks.jar"
        run("kotlinc", TESTS / "FromKotlin.kt", "-classpath", path, "-include-runtime", "-d", demo)
        run(java, "-Xcheck:jni", f"-Djava.library.path={kit}",
            "-cp", path + os.pathsep + str(demo), "FromKotlinKt")


def swift_check(work, kit):
    check = work / "price-check"
    run("swiftc", "-import-objc-header", kit / "blasto.h", NATIVE / "Price.swift",
        TESTS / "main.swift", "-L", kit, "-lblasto", "-Xlinker", "-rpath",
        "-Xlinker", kit, "-o", check)
    run(check)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", required=True, type=Path, help="source-built Blasto CLI")
    parser.add_argument("--output", type=Path, help="keep the Linux JVM kit in a new folder")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--kotlin", action="store_true", help="also run the Kotlin caller")
    group.add_argument("--swift", action="store_true", help="run only the host Swift checks")
    args = parser.parse_args()
    if not args.swift and sys.platform != "linux":
        parser.error("the JVM kit currently targets the Linux host")
    if args.output is not None:
        if args.swift:
            parser.error("--output is only for the Linux JVM kit")
        if args.output.exists() or args.output.is_symlink():
            parser.error("choose a new output folder")
    try:
        with TemporaryDirectory() as temp:
            work = Path(temp).resolve()
            kit = work / "kit"
            run(args.blasto.resolve(), "build", NATIVE / "price.blasto", "--emit=native",
                "--function", "price", "--release", "-o", kit)
            if args.swift:
                swift_check(work, kit)
            else:
                jvm_check(work, kit, args.kotlin)
                if args.output is not None:
                    shutil.copytree(kit, args.output)
                    print(f"Built {args.output}")
    except subprocess.CalledProcessError as error:
        sys.exit(f"{error.cmd[0]} failed with exit code {error.returncode}.")
    except OSError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
