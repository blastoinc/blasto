"""Use synthetic executable headers in a new private test home for every case."""

import contextlib
import hashlib
import io
import os
from pathlib import Path
import runpy
import shutil
import stat
import sys
import tempfile
import unittest
from unittest.mock import patch


tool = runpy.run_path(str(Path(__file__).with_name("install.py")))
Installation = tool["Installation"]
main = tool["main"]
native_copy = tool["native_copy"]


def fixture(target, contents=b"first"):
    # Only the header fields checked by the installer. These cannot run.
    if target == "darwin-arm64":
        return bytes.fromhex("cf fa ed fe 0c 00 00 01 00 00 00 00 02 00 00 00") + bytes(16) + contents
    return (b"MZ" + bytes(58) + (64).to_bytes(4, "little") + b"PE\0\0\x64\x86"
            + bytes(16) + b"\x02\x00\x0b\x02" + contents)


class Install:
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        self.home = root / "Test user é"
        self.parent = self.home.joinpath(*tool["LAYOUT"][self.target][0])
        self.parent.mkdir(parents=True)
        self.app = Installation(self.home, self.target)
        self.source = root / "example build" / self.app.name
        self.source.parent.mkdir()
        with open(self.source, "xb", opener=lambda p, flags: os.open(p, flags, 0o700)) as file:
            file.write(fixture(self.target))
        self.first = hashlib.sha256(self.source.read_bytes()).hexdigest()
        if not self.target.startswith(sys.platform + "-"):
            # Linux exercises both layouts and the file transaction logic.
            self.enterContext(patch.dict(main.__globals__, native_copy=shutil.copy2))

    def test_lifecycle(self):
        sibling = self.parent / "Unrelated"
        sibling.write_bytes(b"keep")
        with self.assertRaises(ValueError):
            self.app.apply("upgrade", self.source)
        self.app.apply("install", self.source, self.first.upper())
        self.assertEqual(self.app.apply("install", self.source), self.first)
        self.assertEqual(self.app.apply("verify"), self.first)
        self.assertEqual(self.app.receipt.read_bytes(), self.app.contents(self.first))
        self.source.write_bytes(fixture(self.target, b"second"))
        with self.assertRaises(ValueError):
            self.app.apply("install", self.source)
        with self.assertRaises(ValueError):
            self.app.apply("upgrade", self.source, self.first)
        self.assertEqual(self.app.apply("verify"), self.first)
        second = self.app.apply("upgrade", self.source)
        self.assertNotEqual(second, self.first)
        self.assertEqual(self.app.apply("verify"), second)
        self.assertEqual(self.app.binary.read_bytes(), self.source.read_bytes())
        self.app.apply("uninstall")
        self.app.apply("uninstall")
        self.assertEqual(list(self.parent.iterdir()), [sibling])
        self.assertEqual(sibling.read_bytes(), b"keep")
        self.assertTrue(self.source.is_file())

    def test_cli_prints_a_stable_path_without_changing_path(self):
        output = io.StringIO()
        before = os.environ.get("PATH")
        with (patch.dict(main.__globals__, host=lambda: self.target),
              patch.object(Path, "home", return_value=self.home),
              patch.object(sys, "argv", ["install.py", "install", str(self.source), "--sha256", self.first]),
              contextlib.redirect_stdout(output)):
            main()
        self.assertEqual(output.getvalue().splitlines(), [str(self.app.binary), "SHA-256 " + self.first])
        self.assertEqual(before, os.environ.get("PATH"))

    def test_bad_inputs(self):
        other = "win32-x64" if self.target == "darwin-arm64" else "darwin-arm64"
        wrong_arch = bytearray(fixture(self.target))
        wrong_arch[4 if self.target == "darwin-arm64" else 68] = 0
        for data in (b"", fixture(other), wrong_arch):
            self.source.write_bytes(data)
            with self.assertRaises(ValueError):
                self.app.apply("install", self.source)
            self.assertFalse(self.app.folder.exists())

    def test_foreign_folder_and_modifications(self):
        self.app.folder.mkdir()
        with self.assertRaises(ValueError):
            self.app.apply("install", self.source)
        self.app.folder.rmdir()
        self.app.apply("install", self.source)
        extra = self.app.folder / "notes"
        extra.write_bytes(b"personal")
        for action in ("install", "upgrade", "uninstall"):
            with self.assertRaises(ValueError):
                self.app.apply(action, self.source)
        self.assertEqual(extra.read_bytes(), b"personal")
        extra.unlink()
        for path in (self.app.binary, self.app.receipt):
            previous = path.read_bytes()
            path.write_bytes(previous + b"changed")
            for action in ("verify", "upgrade", "uninstall"):
                with self.assertRaises(ValueError):
                    self.app.apply(action, self.source)
            self.assertEqual(path.read_bytes(), previous + b"changed")
            path.write_bytes(previous)

    def test_other_writer_and_corrupt_copy(self):
        self.app.lock.mkdir()
        with self.assertRaises(FileExistsError):
            self.app.apply("install", self.source)
        self.app.lock.rmdir()
        self.app.apply("install", self.source)
        self.source.write_bytes(fixture(self.target, b"second"))

        def corrupt(source, destination):
            shutil.copy2(source, destination)
            destination.write_bytes(fixture(self.target, b"incomplete"))

        with patch.dict(main.__globals__, native_copy=corrupt), self.assertRaises(ValueError):
            self.app.apply("upgrade", self.source)
        self.assertEqual(self.app.apply("verify"), self.first)
        self.assertEqual(list(self.parent.iterdir()), [self.app.folder])

    def test_locked_executable_and_interrupted_receipt(self):
        self.app.apply("install", self.source)
        self.source.write_bytes(fixture(self.target, b"new"))
        real_replace = os.replace

        def locked(source, destination):
            if destination == self.app.binary:
                raise PermissionError("busy")
            real_replace(source, destination)

        with patch.object(os, "replace", locked), self.assertRaises(PermissionError):
            self.app.apply("upgrade", self.source)
        self.assertEqual(self.app.apply("verify"), self.first)
        self.assertEqual(self.app.receipt.read_bytes(), self.app.contents(self.first))

        def interrupted(source, destination):
            if source.name == tool["RECEIPT"]:
                raise OSError("interrupted")
            real_replace(source, destination)

        with patch.object(os, "replace", interrupted), self.assertRaises(OSError):
            self.app.apply("upgrade", self.source)
        current = hashlib.sha256(self.source.read_bytes()).hexdigest()
        self.assertEqual(self.app.apply("verify"), current)
        self.app.apply("upgrade", self.source)
        self.assertEqual(self.app.receipt.read_bytes(), self.app.contents(current))

    @unittest.skipIf(sys.platform == "win32", "Making symlinks can require Windows privileges")
    def test_links_are_not_followed(self):
        self.app.folder.symlink_to(self.source.parent, target_is_directory=True)
        with self.assertRaises(ValueError):
            self.app.apply("uninstall")
        self.app.folder.unlink()
        self.app.apply("install", self.source)
        self.app.binary.unlink()
        self.app.binary.symlink_to(self.source)
        with self.assertRaises(ValueError):
            self.app.apply("upgrade", self.source)
        self.app.binary.unlink()
        os.link(self.source, self.app.binary)
        with self.assertRaises(ValueError):
            self.app.apply("uninstall")
        self.assertEqual(self.source.read_bytes(), fixture(self.target))

    def test_reparse_points(self):
        class Junction:
            st_mode = stat.S_IFDIR
            st_file_attributes = stat.FILE_ATTRIBUTE_REPARSE_POINT
        with patch.object(Path, "lstat", return_value=Junction()), self.assertRaises(ValueError):
            Installation(self.home, self.target)


class Windows(Install, unittest.TestCase):
    target = "win32-x64"


@unittest.skipIf(sys.platform == "win32", "Mac fixtures need POSIX execute bits")
class Mac(Install, unittest.TestCase):
    target = "darwin-arm64"


if __name__ == "__main__":
    unittest.main(verbosity=2)
