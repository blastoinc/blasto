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
