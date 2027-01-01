"""Synthetic packaging checks. These do not compile Android or Apple binaries."""
import io
from pathlib import Path
import plistlib
import runpy
import shutil
import struct
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import zipfile


MODULE = runpy.run_path(str(Path(__file__).resolve().parents[1] / "package.py"))
# Patch only the local functions used by this test, never the production CLI.
BUILD = MODULE["main"].__globals__
HEADER = b"#define BLASTO_ABI_VERSION 1u\nBlastoResult blasto_v1_u32_u8_to_u32_price(...);\n"
REPORT = """
  LOAD 0x000000 0x000000 0x000000 0x4000 0x4000 R E 0x4000
  0x0000000000000001 (NEEDED) Shared library: [libc.so]
  123: 0000000000034ec0 64 FUNC GLOBAL DEFAULT 16 Java_dev_blasto_price_Price_cents
  124: 0000000000034f10 52 FUNC GLOBAL DEFAULT 16 blasto_v1_u32_u8_to_u32_price
Displaying notes found in: .note.android.ident
  Android 0x00000084 NT_VERSION
"""


def apple_object(cpu, commands):
    return ("Mach header\n      magic cputype cpusubtype caps filetype ncmds sizeofcmds flags\n"
            f"MH_MAGIC_64 {cpu} ALL 0x00 OBJECT 4 512 SUBSECTIONS_VIA_SYMBOLS\n"
            f"Load command 1\n      cmd {commands}\n")


DEVICE = apple_object("ARM64", "LC_VERSION_MIN_IPHONEOS")
SIMULATOR = apple_object("ARM64", "LC_BUILD_VERSION\n  platform iossimulator")
INTEL = apple_object("X86_64", "LC_VERSION_MIN_IPHONEOS")


def elf(machine):
    return struct.pack("<6s10xHH", b"\x7fELF\x02\x01", 3, machine)


class Packages(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.seen = []
        self.report = REPORT
        self.objects = {"aarch64-apple-ios": DEVICE, "aarch64-apple-ios-sim": SIMULATOR,
                        "x86_64-apple-ios": INTEL}
        self.extra_member = ""
        self.jni = b"fixture jar"

    def compile(self, *args):
        if args[0] == self.root / "java":
            self.assertIn("-h", args)
            header = Path(args[args.index("-h") + 1]) / "dev_blasto_price_Price.h"
            header.write_text("// Fixture JNI header")
            dest = Path(args[args.index("-d") + 1]) / "dev/blasto/price/Price.class"
            dest.parent.mkdir(parents=True)
            dest.write_bytes(self.jni)
        elif args[0] == self.root / "clang":
            triple = args[1].split("=")[1]
            self.assertIn("-Wl,-z,defs,-z,max-page-size=16384", args)
            script = args[args.index("-Xlinker") + 1]
            self.assertTrue(script.startswith("--version-script="))
            self.assertEqual(Path(script.split("=", 1)[1]).read_text().strip(),
                             "{ global: Java_dev_blasto_price_Price_cents; "
                             "blasto_v1_u32_u8_to_u32_price; local: *; };")
            self.assertIn("-Wl,--gc-sections,--strip-debug", args)
            self.assertIn(BUILD["JVM"] / "price_jni.c", args)
            bridge = args[-1]
            self.assertIn(bridge.parent / "libblasto.a", args)
            self.assertTrue((bridge.parent.parent / "dev_blasto_price_Price.h").exists())
            machine = {"aarch64-linux-android24": 183, "x86_64-linux-android24": 62}[triple]
            bridge.write_bytes(elf(machine))
        elif args[0] == "xcrun":
            _, _, create, arm, intel, out, dest = args
            self.assertEqual((create, out), ("-create", "-output"))
            self.assertEqual(arm.parent.name, "aarch64-apple-ios-sim")
            self.assertEqual(intel.parent.name, "x86_64-apple-ios")
            dest.write_bytes(arm.read_bytes() + intel.read_bytes())
        elif args[0] == "xcodebuild":
            self.assertEqual(args[1], "-create-xcframework")
            package = args[-1]
            entries = []
            for index, name in [(2, "ios-arm64"), (6, "ios-arm64_x86_64-simulator")]:
                flag, archive, headers_flag, headers = args[index:index + 4]
                self.assertEqual((flag, headers_flag), ("-library", "-headers"))
                entry = {"LibraryIdentifier": name, "LibraryPath": archive.name,
                         "HeadersPath": "Headers", "SupportedPlatform": "ios",
                         "SupportedArchitectures": ["arm64"]}
                if index == 6:
                    entry["SupportedPlatformVariant"] = "simulator"
                    entry["SupportedArchitectures"].append("x86_64")
                else:
                    self.assertEqual(archive.parent.name, "aarch64-apple-ios")
                entries.append(entry)
                shutil.copytree(headers, package / name / "Headers")
                shutil.copyfile(archive, package / name / archive.name)
            (package / "Info.plist").write_bytes(plistlib.dumps({"AvailableLibraries": entries}))
        else:
            triple, flag, kit = args[-3:]
            self.assertEqual(args[1:-3], ("build", BUILD["SOURCE"], "--emit=native",
                                         "--function", "price", "--release", "--target"))
            self.assertEqual(flag, "-o")
            self.seen.append(triple)
            kit.mkdir()
            (kit / "blasto.h").write_bytes(HEADER)
            (kit / "libblasto.a").write_bytes(b"!<arch>\n" + triple.encode())

    def inspect(self, *args):
        if args[0] == self.root / "llvm-readelf":
            self.assertIn("--section-headers", args)
            return self.report
        if args[0] == "ar":
            self.assertEqual(args[1], "t")
            count = self.objects[args[-1].parent.name].count("Mach header")
            return "__.SYMDEF SORTED\n" + "price.o\n" * count + self.extra_member
        self.assertEqual(args[0], "xcrun")
        if args[1] == "lipo":
            return "x86_64" if args[-1].parent.name.startswith("x86_64") else "arm64"
        if args[1] == "objdump":
            self.assertEqual(args[2:-1], ("--macho", "--private-headers"))
            return self.objects[args[-1].parent.name]
        self.assertEqual(args[1], "nm")
        return "_blasto_v1_u32_u8_to_u32_price\n"

    def package(self, platform, output):
        argv = ["package.py", platform, "--blasto", "unused", "--output", str(output)]
        with patch.dict(BUILD, run=self.compile, read=self.inspect,
                        android_tools=lambda: (self.root, self.root / "java")), \
                patch.object(sys, "platform", "darwin" if platform == "ios" else "linux"), \
                patch.object(sys, "argv", argv), patch.object(sys, "stdout", io.StringIO()):
            MODULE["main"]()

    def test_aar_contents(self):
        output = self.root / "sale price.aar"
        self.package("android", output)
        self.assertEqual(self.seen, ["aarch64-linux-android", "x86_64-linux-android"])
        with zipfile.ZipFile(output) as aar:
            self.assertEqual(set(aar.namelist()), {
                "AndroidManifest.xml", "classes.jar", "proguard.txt", "R.txt", "res/",
                "jni/arm64-v8a/libblasto_price.so", "jni/x86_64/libblasto_price.so"})
            self.assertIn(b'minSdkVersion="24"', aar.read("AndroidManifest.xml"))
            self.assertIn(b"dev.blasto.price.Price", aar.read("proguard.txt"))
            self.assertEqual(aar.read("jni/arm64-v8a/libblasto_price.so"), elf(183))
            self.assertEqual(aar.read("jni/x86_64/libblasto_price.so"), elf(62))
            with zipfile.ZipFile(io.BytesIO(aar.read("classes.jar"))) as jar:
                self.assertEqual(jar.read("dev/blasto/price/Price.class"), self.jni)

    def test_invalid_android_library_never_published(self):
        output = self.root / "price.aar"
        for key, wrong in [("Android", "Linux"), ("libc.so", "libc.so.6"),
                           ("_Price_cents", "_Price_other"), ("0x4000", "0x1000")]:
            self.report = REPORT.replace(key, wrong)
            with self.assertRaises(SystemExit):
                self.package("android", output)
            self.assertEqual(list(self.root.iterdir()), [])
        image = self.root / "wrong.so"
        image.write_bytes(elf(62))
        with self.assertRaisesRegex(ValueError, "CPU"):
            MODULE["check_android"](image, 183, "unused")

    def test_android_exports_only_the_two_price_functions(self):
        output = self.root / "price.aar"
        for report in (REPORT.replace(BUILD["SYMBOL"], "wrong_price"),
                       REPORT + "  125: 0000000000034f60 12 FUNC GLOBAL DEFAULT 16 helper\n"):
            self.report = report
            with self.assertRaisesRegex(SystemExit, "exports"):
                self.package("android", output)
            self.assertFalse(output.exists())

    def test_android_release_rejects_debug_data(self):
        output = self.root / "price.aar"
        self.report += "  [24] .debug_info PROGBITS 0000000000000000 0e583f 0f3cc8 00 0 0 1\n"
        with self.assertRaisesRegex(SystemExit, "debug"):
            self.package("android", output)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_device_and_simulator_are_separate(self):
        output = self.root / "BlastoPrice.xcframework"
        self.package("ios", output)
        self.assertEqual(self.seen, [
            "aarch64-apple-ios", "aarch64-apple-ios-sim", "x86_64-apple-ios"])
        device = output / "ios-arm64"
        simulator = output / "ios-arm64_x86_64-simulator"
        self.assertEqual((device / "Headers" / "blasto.h").read_bytes(), HEADER)
        self.assertIn('header "blasto.h"', (simulator / "Headers" / "module.modulemap").read_text())
        info = output / "Info.plist"
        entries = plistlib.loads(info.read_bytes())["AvailableLibraries"]
        entries[1]["SupportedArchitectures"] = ["arm64"]
        info.write_bytes(plistlib.dumps({"AvailableLibraries": entries}))
        with self.assertRaisesRegex(ValueError, "architectures"):
            MODULE["check_xcframework"](output, device / "libBlastoPrice.a",
                                        simulator / "libBlastoPrice.a", device / "Headers")

    def test_wrong_apple_objects_stop_packaging(self):
        for triple, report in [
            ("aarch64-apple-ios", SIMULATOR),
            ("aarch64-apple-ios", DEVICE.replace("IPHONEOS", "MACOSX")),
            ("aarch64-apple-ios", DEVICE + SIMULATOR),
            ("aarch64-apple-ios-sim", DEVICE),
            ("aarch64-apple-ios-sim", DEVICE + SIMULATOR),
            ("aarch64-apple-ios-sim", SIMULATOR + apple_object("ARM64", "LC_SYMTAB")),
            ("aarch64-apple-ios-sim", SIMULATOR.replace("iossimulator", "ios")),
            ("aarch64-apple-ios-sim", SIMULATOR + "      cmd LC_VERSION_MIN_IPHONEOS\n"),
            ("x86_64-apple-ios", INTEL + SIMULATOR),
            ("x86_64-apple-ios", INTEL.replace("IPHONEOS", "MACOSX")),
            ("x86_64-apple-ios", ""),
        ]:
            with self.subTest(triple=triple, report=report), patch.dict(self.objects, {triple: report}):
                with TemporaryDirectory(dir=self.root) as work:
                    with self.assertRaisesRegex(SystemExit, triple):
                        self.package("ios", Path(work) / "price.xcframework")
                    self.assertEqual(list(Path(work).iterdir()), [])

    def test_skipped_archive_member_stops_packaging(self):
        self.extra_member = "linux.o\n"
        with self.assertRaisesRegex(SystemExit, "member"):
            self.package("ios", self.root / "price.xcframework")
        self.assertEqual(list(self.root.iterdir()), [])

    def test_current_and_legacy_apple_targets(self):
        self.objects["aarch64-apple-ios"] += apple_object("ARM64", "LC_BUILD_VERSION\n  platform ios")
        self.objects["x86_64-apple-ios"] += SIMULATOR.replace("ARM64", "X86_64")
        self.package("ios", self.root / "price.xcframework")

    def test_existing_output_is_untouched(self):
        output = self.root / "old.aar"
        output.write_text("keep")
        with patch("sys.stderr", new=io.StringIO()), self.assertRaises(SystemExit):
            self.package("android", output)
        self.assertEqual(output.read_text(), "keep")
        self.assertEqual(self.seen, [])


if __name__ == "__main__":
    unittest.main()
