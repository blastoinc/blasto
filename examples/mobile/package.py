"""Build a local Android AAR or iOS XCFramework for the Blasto price example."""
import argparse
import filecmp
import os
from pathlib import Path
import plistlib
import re
import shutil
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
import zipfile


HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "native" / "price.blasto"
JVM = HERE / "jvm"
SYMBOL = "blasto_v1_u32_u8_to_u32_price"
JNI = "Java_dev_blasto_price_Price_cents"
ANDROID = {
    "arm64-v8a": ("aarch64-linux-android", 183),
    "x86_64": ("x86_64-linux-android", 62),
}
IOS = {
    "aarch64-apple-ios": ("arm64", "ios"),
    "aarch64-apple-ios-sim": ("arm64", "iossimulator"),
    "x86_64-apple-ios": ("x86_64", "iossimulator"),
}
API = 24
LIBRARY = "libBlastoPrice.a"
MODULE = 'module BlastoPrice {\n    header "blasto.h"\n    export *\n}\n'


def run(*args):
    subprocess.run(args, check=True)


def read(*args):
    return subprocess.check_output(args, text=True)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def target(compiler, work, triple):
    kit = work / triple
    run(compiler, "build", SOURCE, "--emit=native", "--function", "price",
        "--release", "--target", triple, "-o", kit)
    archive = kit / "libblasto.a"
    with archive.open("rb") as stream:
        require(stream.read(8) == b"!<arch>\n", f"Expected a static archive for {triple}")
    header = (kit / "blasto.h").read_bytes()
    require(SYMBOL.encode() + b"(" in header and b"#define BLASTO_ABI_VERSION 1u" in header,
            f"Unexpected price ABI for {triple}")
    return archive, header


def android_tools():
    require(sys.platform in ("darwin", "linux"), "Use a Linux or macOS NDK host")
    host = "darwin-x86_64" if sys.platform == "darwin" else "linux-x86_64"
    ndk = os.environ.get("ANDROID_NDK_HOME")
    jdk = os.environ.get("JAVA_HOME")
    require(ndk and jdk, "Set ANDROID_NDK_HOME and JAVA_HOME before building the AAR")
    tools = Path(ndk).resolve() / "toolchains/llvm/prebuilt" / host / "bin"
    java = Path(jdk).resolve() / "bin/java"
    for tool in (tools / "clang", tools / "llvm-readelf", java):
        require(tool.is_file(), f"Missing build tool {tool}")
    return tools, java


def java_api(work, java):
    classes = work / "classes"
    classes.mkdir()
    run(java, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-source", "8", "-target", "8",
        "-Xlint:-options", "-h", work, "-d", classes, JVM / "Price.java")
    jar = work / "classes.jar"
    with zipfile.ZipFile(jar, "x") as output:
        name = "dev/blasto/price/Price.class"
        output.write(classes / name, name)
    return jar


def check_android(library, machine, readelf):
    # Linux and Android share ELF machine numbers. Also require the NDK
    # startup object's Android note and only Android system dependencies.
    with library.open("rb") as stream:
        prefix = stream.read(20)
    require(len(prefix) == 20 and prefix[:6] == b"\x7fELF\x02\x01"
            and struct.unpack_from("<HH", prefix, 16) == (3, machine),
            f"Wrong shared library type or CPU in {library}")
    report = read(readelf, "--wide", "--notes", "--dynamic", "--dyn-syms",
                  "--program-headers", "--section-headers", library)
    require(not re.search(r"\]\s+\.z?debug_\w+\s+", report),
            "Unexpected debug sections in the Android release library")
    require(".note.android.ident" in report and "Android" in report,
            "Missing the NDK Android identification note")
    needed = set(re.findall(r"\(NEEDED\).*?\[([^\]]+)\]", report))
    require("libc.so" in needed and needed <= {"libc.so", "libm.so", "liblog.so", "libdl.so"}
            and "GLIBC_" not in report, "Unexpected Android library dependency")
    # Defined dynamic symbols only. Imported Android functions have index UND.
    exports = re.findall(
        r"^\s*\d+:\s+\S+\s+\S+\s+(\S+)\s+(GLOBAL|WEAK)\s+(DEFAULT|PROTECTED)\s+"
        r"(?:\d+|ABS)\s+(\S+)", report, re.M)
    require(set(exports) == {("FUNC", "GLOBAL", "DEFAULT", name) for name in (JNI, SYMBOL)},
            "Expected only the Java and Dart price exports")
    loads = [line.split()[-1] for line in report.splitlines() if line.lstrip().startswith("LOAD ")]
    require(loads and all(int(align, 0) >= 16384 for align in loads),
            "Expected 16 KiB aligned Android load segments")


def android(compiler, work):
    tools, java = android_tools()
    jar = java_api(work, java)
    # Java calls JNI. Dart calls the versioned C function in the same library.
    exports = work / "price.map"
    exports.write_text(f"{{ global: {JNI}; {SYMBOL}; local: *; }};\n", encoding="ascii")
    manifest = (f'<manifest xmlns:android="http://schemas.android.com/apk/res/android" '
                f'package="dev.blasto.price"><uses-sdk android:minSdkVersion="{API}"/></manifest>\n')
    package = work / "price.aar"
    with zipfile.ZipFile(package, "x", compression=zipfile.ZIP_DEFLATED) as aar:
        aar.writestr("AndroidManifest.xml", manifest)
        aar.write(jar, "classes.jar")
        aar.write(JVM / "consumer-rules.pro", "proguard.txt")
        aar.writestr("R.txt", "")
        aar.writestr("res/", "")
        previous = None
        for abi, (triple, machine) in ANDROID.items():
            archive, header = target(compiler, work, triple)
            require(previous is None or previous == header, "Android headers disagree")
            previous = header
            bridge = archive.parent / "libblasto_price.so"
            # Use the NDK's <jni.h>, never the host JDK's. Fold the static
            # archive into this bridge so there is only one library to load.
            run(tools / "clang", f"--target={triple}{API}", "-std=c11", "-fPIC", "-shared",
                "-O2", "-Wl,-z,defs,-z,max-page-size=16384",
                "-Xlinker", f"--version-script={exports}",
                "-Wl,--gc-sections,--strip-debug",
                "-Wl,-soname,libblasto_price.so", "-iquote", work, "-iquote", archive.parent,
                JVM / "price_jni.c", archive, "-lunwind", "-llog", "-ldl", "-lm", "-o", bridge)
            check_android(bridge, machine, tools / "llvm-readelf")
            aar.write(bridge, f"jni/{abi}/{bridge.name}")
    return package


def check_ios_objects(archive, triple, *objdump):
    cpu, platform = IOS[triple]
    details = read(*objdump, "--macho", "--private-headers", archive)
    # An archive can mix device and simulator code even if lipo sees only arm64.
    objects = re.split(r"^Mach header$", details, flags=re.M)[1:]
    require(objects, f"No Mach-O objects for {triple}")
    # Mach-O mode silently skips other formats. Count archive members separately,
    # excluding the symbol index that some versions of ar list alongside them.
    members = [name for name in read("ar", "t", archive).splitlines()
               if not re.fullmatch(r"__\.SYMDEF(_64)?( SORTED)?", name)]
    require(len(members) == len(objects), f"Unrecognized archive member for {triple}")
    for name, obj in zip(members, objects):
        where = f"{name} for {triple}"
        header = re.search(r"^MH_MAGIC_64\s+(\S+)\s+\S+\s+\S+\s+OBJECT\b", obj, re.M)
        require(header and header[1].lower() == cpu, f"Wrong CPU or file type in {where}")
        versions = re.findall(r"^\s*cmd\s+(LC_BUILD_VERSION|LC_VERSION_MIN_\w+)$", obj, re.M)
        platforms = re.findall(r"^\s*platform\s+(\S+)$", obj.lower(), re.M)
        # Older iOS targets use the same command on arm64 devices and Intel
        # simulators. Apple silicon simulators always carry an explicit platform.
        if versions == ["LC_VERSION_MIN_IPHONEOS"]:
            require(triple != "aarch64-apple-ios-sim" and not platforms,
                    f"Expected a simulator platform in {where}")
        else:
            require(versions == ["LC_BUILD_VERSION"] and platforms == [platform],
                    f"Wrong or missing platform in {where}")
    return len(objects)


def check_xcframework(package, device, simulator, headers):
    info = plistlib.loads((package / "Info.plist").read_bytes())
    expected = {"": (device, ["arm64"]), "simulator": (simulator, ["arm64", "x86_64"])}
    for entry in info["AvailableLibraries"]:
        variant = entry.get("SupportedPlatformVariant", "")
        require(entry["SupportedPlatform"] == "ios" and variant in expected,
                "Unexpected or duplicate XCFramework platform")
        archive, architectures = expected.pop(variant)
        require(sorted(entry["SupportedArchitectures"]) == architectures,
                "Unexpected XCFramework architectures")
        name = entry["LibraryIdentifier"]
        require(re.fullmatch(r"ios-[A-Za-z0-9_-]+", name) and entry["LibraryPath"] == LIBRARY
                and entry["HeadersPath"] == "Headers", "Unexpected XCFramework layout")
        folder = package / name
        for original in (archive, headers / "blasto.h", headers / "module.modulemap"):
            copy = folder / (LIBRARY if original == archive else "Headers/" + original.name)
            require(filecmp.cmp(original, copy, shallow=False), f"Unexpected contents of {copy}")
    require(not expected, "Missing an XCFramework platform")


def ios(compiler, work):
    require(sys.platform == "darwin", "Use macOS with Xcode for iOS packaging")
    headers = work / "Headers"
    headers.mkdir()
    (headers / "module.modulemap").write_text(MODULE)
    archives = []
    for triple, (cpu, _) in IOS.items():
        archive, header = target(compiler, work, triple)
        if not archives:
            (headers / "blasto.h").write_bytes(header)
        require((headers / "blasto.h").read_bytes() == header, "Apple headers disagree")
        require(read("xcrun", "lipo", "-archs", archive).split() == [cpu],
                f"Wrong architecture for {triple}")
        require("_" + SYMBOL in read("xcrun", "nm", "-gUj", archive).splitlines(),
                f"Missing price export for {triple}")
        check_ios_objects(archive, triple, "xcrun", "objdump")
        archives.append(archive)
    # Device arm64 and simulator arm64 must never share a universal library.
    device = archives[0].with_name(LIBRARY)
    archives[0].rename(device)
    simulator = work / LIBRARY
    run("xcrun", "lipo", "-create", *archives[1:], "-output", simulator)
    package = work / "BlastoPrice.xcframework"
    run("xcodebuild", "-create-xcframework", "-library", device, "-headers", headers,
        "-library", simulator, "-headers", headers, "-output", package)
    check_xcframework(package, device, simulator, headers)
    return package


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("platform", choices=("android", "ios"))
    parser.add_argument("--blasto", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    output = args.output
    suffix = ".aar" if args.platform == "android" else ".xcframework"
    if output.suffix != suffix or output.exists() or output.is_symlink():
        parser.error(f"choose a new output path ending in {suffix}")
    if not output.parent.is_dir():
        parser.error("create the output parent directory first")
    build = android if args.platform == "android" else ios
    try:
        with TemporaryDirectory(dir=output.parent) as temp:
            package = build(args.blasto.resolve(), Path(temp).resolve())
            # Publish locally only after all target checks pass. Both
            # operations refuse an existing path, even after a concurrent build.
            if args.platform == "android":
                os.link(package, output)
            else:
                shutil.copytree(package, output)
    except subprocess.CalledProcessError as error:
        sys.exit(f"{error.cmd[0]} failed with exit code {error.returncode}")
    except (OSError, ValueError, KeyError, plistlib.InvalidFileException) as error:
        sys.exit(str(error))
    print(f"Built {output}")


if __name__ == "__main__":
    main()
