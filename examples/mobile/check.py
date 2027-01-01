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


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def build_jni(work, kit, jni, errors, host):
    source = JVM / "price_jni.c"
    fixture = TESTS / "status.c"
    if host == "win32":
        # The native kit contains the DLL and header, without an MSVC import
        # library. Build that link input and all side files outside the kit.
        symbol = "blasto_v1_u32_u8_to_u32_price"
        (work / "price.def").write_text(f"LIBRARY blasto.dll\nEXPORTS\n{symbol}\n", encoding="ascii")
        run("lib", "/nologo", "/machine:x64", "/def:price.def", "/out:blasto.lib", cwd=work)
        cc = ["cl", "/nologo", "/std:c11", "/LD", "/I", kit]
        bridge = "blasto_price.dll"
        run(*cc, "/I", jni, "/I", jni / "win32", source, "blasto.lib", "/Fe:" + bridge, cwd=work)
        shutil.copyfile(work / bridge, kit / bridge)
        run(*cc, fixture, "/Fe:blasto.dll", "/link", "/EXPORT:" + symbol, cwd=errors)
    else:
        cc = ["cc", "-std=c11", "-fPIC", "-Wall", "-Wextra", "-Werror", "-I", kit]
        includes = ["-I", jni, "-I", jni / host]
        if host == "darwin":
            bridge = "libblasto_price.dylib"
            library = kit / "libblasto.dylib"
            run(*cc, "-dynamiclib", *includes, source, library, "-Wl,-headerpad_max_install_names",
                "-Wl,-install_name,@loader_path/" + bridge, "-o", kit / bridge)
            # Point the bridge at its sibling even after moving the output
            # folder. Restore the local ad hoc signature after editing it.
            names = subprocess.check_output(["otool", "-D", library], text=True).splitlines()
            if len(names) != 2 or not names[1]:
                sys.exit("Expected one install name for the host price library.")
            sibling = "@loader_path/" + library.name
            if names[1] != sibling:
                run("install_name_tool", "-change", names[1], sibling, kit / bridge)
            deps = subprocess.check_output(["otool", "-L", kit / bridge], text=True).splitlines()
            if not any(line.strip().startswith(sibling + " (") for line in deps[1:]):
                sys.exit("The JNI bridge must load libblasto.dylib from its own folder.")
            run("codesign", "--force", "--sign", "-", kit / bridge)
            run(*cc, "-dynamiclib", fixture, "-o", errors / library.name)
        else:
            bridge = "libblasto_price.so"
            run(*cc, "-shared", "-Wl,-z,defs", *includes, source, "-L", kit,
                "-lblasto", "-Wl,-rpath,$ORIGIN", "-o", kit / bridge)
            run(*cc, "-shared", "-Wl,-z,defs", fixture, "-o", errors / "libblasto.so")
    shutil.copyfile(kit / bridge, errors / bridge)


def jvm_check(work, kit, kotlin):
    java_home = os.environ.get("JAVA_HOME")
    if not java_home:
        sys.exit("Set JAVA_HOME to a JDK 17 or newer with JNI headers.")
    jdk = Path(java_home).resolve()
    java = jdk / "bin" / ("java.exe" if sys.platform == "win32" else "java")
    jni = jdk / "include"
    classes = work / "classes"
    classes.mkdir()
    javac = [java, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-source", "8", "-target", "8", "-Xlint:-options"]
    run(*javac, "-h", kit, "-d", classes, JVM / "Price.java")
    with zipfile.ZipFile(kit / "price.jar", "x") as jar:
        name = "dev/blasto/price/Price.class"
        jar.write(classes / name, name)
    shutil.copyfile(JVM / "consumer-rules.pro", kit / "consumer-rules.pro")

    errors = work / "errors"
    errors.mkdir()
    build_jni(work, kit, jni, errors, sys.platform)
    # Compile and run against the jar alone, outside the adapter class tree.
    checks = work / "checks"
    checks.mkdir()
    run(*javac, "-classpath", kit / "price.jar", "-d", checks, TESTS / "PriceCheck.java")
    path = os.pathsep.join([str(kit / "price.jar"), str(checks)])
    run(java, "-Xcheck:jni", f"-Djava.library.path={kit}", "-cp", path, "PriceCheck")

    # Keep the error fixture out of the kit, even when --output is requested.
    run(java, "-Xcheck:jni", f"-Djava.library.path={errors}", "-cp", path, "PriceCheck", "errors")

    if kotlin:
        demo = work / "checks.jar"
        compiler = "kotlinc.bat" if sys.platform == "win32" else "kotlinc"
        run(compiler, TESTS / "FromKotlin.kt", "-classpath", path, "-include-runtime", "-d", demo)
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
    parser.add_argument("--output", type=Path, help="keep the host JVM kit in a new folder")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--kotlin", action="store_true", help="also run the Kotlin caller")
    group.add_argument("--swift", action="store_true", help="run only the host Swift checks")
    args = parser.parse_args()
    if not args.swift and sys.platform not in ("linux", "darwin", "win32"):
        parser.error("use Linux, macOS or Windows x64 for the JVM kit")
    if args.output is not None:
        if args.swift:
            parser.error("--output is only for the JVM kit")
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
