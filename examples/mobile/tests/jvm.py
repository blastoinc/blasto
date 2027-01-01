"""Check the host link commands without installing other platforms' SDKs."""
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest
from unittest.mock import patch


MOBILE = Path(__file__).resolve().parents[1]
build_jni = runpy.run_path(str(MOBILE / "check.py"))["build_jni"]
SYMBOL = "blasto_v1_u32_u8_to_u32_price"


class HostBridge(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="price check ")
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name)
        self.kit = self.work / "kit"
        self.errors = self.work / "errors"
        self.jni = self.work / "jdk" / "include"
        self.kit.mkdir()
        self.errors.mkdir()
        self.calls = []

    def command(self, tool, *args, cwd=None):
        self.calls.append((tool, args, cwd))
        if tool == "cc":
            args[args.index("-o") + 1].write_bytes(b"linked")
        elif tool == "cl":
            name = next(a[4:] for a in args if str(a).startswith("/Fe:"))
            (cwd / name).write_bytes(b"linked")
        elif tool == "codesign":
            args[-1].write_bytes(b"signed")

    def build(self, host, *otool):
        with patch.dict(build_jni.__globals__, run=self.command), \
                patch.object(subprocess, "check_output", side_effect=otool):
            build_jni(self.work, self.kit, self.jni, self.errors, host)

    def check_files(self, bridge, library, content=b"linked"):
        self.assertEqual(set(self.kit.iterdir()), {self.kit / bridge})
        self.assertEqual(set(self.errors.iterdir()), {self.errors / bridge, self.errors / library})
        self.assertEqual((self.kit / bridge).read_bytes(), content)
        self.assertEqual((self.errors / bridge).read_bytes(), content)

    def test_linux(self):
        self.build("linux")
        self.check_files("libblasto_price.so", "libblasto.so")
        args = self.calls[0][1]
        self.assertIn(self.jni / "linux", args)
        self.assertIn("-Wl,-rpath,$ORIGIN", args)
        self.assertIn("-lblasto", args)

    def test_windows(self):
        self.build("win32")
        self.check_files("blasto_price.dll", "blasto.dll")
        self.assertEqual((self.work / "price.def").read_text().splitlines(),
                         ["LIBRARY blasto.dll", "EXPORTS", SYMBOL])
        lib, bridge, fixture = self.calls
        self.assertEqual(lib, ("lib", ("/nologo", "/machine:x64", "/def:price.def", "/out:blasto.lib"), self.work))
        self.assertIn(self.jni / "win32", bridge[1])
        self.assertIn("blasto.lib", bridge[1])
        self.assertIn("/EXPORT:" + SYMBOL, fixture[1])
        self.assertEqual(fixture[2], self.errors)

    def test_mac_rewrites_dependency_before_signing(self):
        name = "@loader_path/libblasto.dylib"
        self.build("darwin", "library:\n/old folder/libblasto.dylib\n",
                   f"bridge:\n\t{name} (compatibility version 0.0.0, current version 0.0.0)\n")
        self.check_files("libblasto_price.dylib", "libblasto.dylib", b"signed")
        self.assertIn(self.jni / "darwin", self.calls[0][1])
        self.assertEqual(self.calls[1], ("install_name_tool", ("-change", "/old folder/libblasto.dylib",
                                                             name, self.kit / "libblasto_price.dylib"), None))

    def test_mac_rejects_multiple_install_names(self):
        with self.assertRaisesRegex(SystemExit, "one install name"):
            self.build("darwin", "library:\none\ntwo\n")
        self.assertEqual(len(self.calls), 1)

    def test_mac_rejects_unchanged_absolute_dependency(self):
        with self.assertRaisesRegex(SystemExit, "own folder"):
            self.build("darwin", "library:\n/tmp/libblasto.dylib\n",
                       "bridge:\n\t/tmp/libblasto.dylib (compatibility version 0.0.0)\n")
        self.assertEqual([tool for tool, _, _ in self.calls], ["cc", "install_name_tool"])


if __name__ == "__main__":
    unittest.main()
