"""Exercise project creation using the existing synthetic package fixtures."""
import io
from pathlib import Path
import runpy
import subprocess
import sys
import unittest
from unittest.mock import patch
import zipfile


HERE = Path(__file__).resolve().parent
PROJECT = runpy.run_path(str(HERE / "prepare.py"))
FIXTURES = runpy.run_path(str(HERE.parent / "tests/package.py"))


class Projects(unittest.TestCase):
    def setUp(self):
        self.packages = FIXTURES["Packages"]()
        self.packages.setUp()
        self.addCleanup(self.packages.doCleanups)
        self.output = self.packages.root / "test project"

    def prepare(self, platform):
        argv = ["prepare.py", platform, "--blasto", "compiler", "--output", str(self.output)]

        def package(command, check):
            self.assertTrue(check)
            self.assertEqual(command[:-1], [
                sys.executable, "-I", HERE.parent / "package.py", platform, "--blasto",
                Path("compiler").resolve(), "--output",
            ])
            self.packages.package(platform, Path(command[-1]))

        with patch.object(subprocess, "run", side_effect=package), patch.object(sys, "argv", argv), \
                patch.object(sys, "stdout", io.StringIO()):
            PROJECT["main"]()

    def test_android(self):
        self.prepare("android")
        with zipfile.ZipFile(self.output / "libs/price.aar") as aar:
            self.assertIn("classes.jar", aar.namelist())
        self.assertTrue((self.output / PROJECT["JAVA"] / "PriceBridgeTest.java").is_file())
        self.assertIn("libs/price.aar", (self.output / "build.gradle").read_text())

    def test_check_reads_the_packaged_jar_and_checks_both_cpus(self):
        check = runpy.run_path(str(HERE / "check.py"))
        work = self.packages.root
        package = work / "price.aar"
        builder = check["BUILDER"]["check_android"].__globals__
        with patch.dict(builder, read=self.packages.inspect), patch.object(sys, "stdout", io.StringIO()):
            for abi in (None, "arm64-v8a", "x86_64"):
                with zipfile.ZipFile(package, "w") as aar:
                    aar.writestr("classes.jar", b"packaged jar")
                    for name, machine in (("arm64-v8a", 183), ("x86_64", 62)):
                        image = FIXTURES["elf"](0 if abi == name else machine)
                        aar.writestr(f"jni/{name}/libblasto_price.so", image)
                if abi is None:
                    jar = check["android_jar"](work, package, work / "llvm-readelf")
                    self.assertEqual(jar.read_bytes(), b"packaged jar")
                else:
                    with self.assertRaisesRegex(ValueError, "CPU"):
                        check["android_jar"](work, package, work / "llvm-readelf")

    def test_ios(self):
        self.prepare("ios")
        self.assertTrue((self.output / "BlastoPrice.xcframework/Info.plist").is_file())
        self.assertTrue((self.output / PROJECT["XCTEST"]).is_file())
        self.assertIn("BlastoPrice.xcframework", (self.output / "Package.swift").read_text())

    def test_existing_project_untouched(self):
        self.output.mkdir()
        with patch.object(sys, "stderr", io.StringIO()), self.assertRaises(SystemExit):
            self.prepare("ios")
        self.assertEqual(list(self.output.iterdir()), [])
        self.assertEqual(self.packages.seen, [])

    def test_failed_package_leaves_no_project(self):
        self.packages.report = ""
        with self.assertRaises(SystemExit), patch.object(sys, "stderr", io.StringIO()):
            self.prepare("android")
        self.assertEqual(list(self.packages.root.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
