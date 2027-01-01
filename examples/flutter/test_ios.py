"""Exercise the Flutter iOS generator with a local template and synthetic archives."""
from pathlib import Path
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "check.py"
PREPARE = runpy.run_path(str(SCRIPT))["prepare_ios"]
MOBILE = runpy.run_path(str(HERE.parent / "mobile/package.py"))
SYMBOL = "_blasto_v1_u32_u8_to_u32_price"


class IOSProject(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory(prefix="Flutter sale ")
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name)
        self.output = self.work / "result"
        self.settings = '#include "Generated.xcconfig"\n'
        self.export = f"0000000000000000 g     F __TEXT,__text {SYMBOL}\n"
        self.checked = []

    def create(self, *args, cwd):
        self.assertEqual(args[:3], ("flutter", "create", "--platforms=ios"))
        self.assertIn("--no-pub", args)
        runner = cwd / "runner"
        configs = runner / "ios/Flutter"
        configs.mkdir(parents=True)
        (runner / ".metadata").write_text("runner")
        for name in ("Debug", "Release"):
            (configs / f"{name}.xcconfig").write_text(self.settings)

    def target(self, compiler, work, triple):
        archive = work / triple / "libblasto.a"
        archive.parent.mkdir()
        archive.write_text(triple)
        return archive, b"price header"

    def inspect(self, archive, triple, *tools):
        self.assertEqual(archive.read_text(), triple)
        self.checked.append(triple)
        return 1

    def prepare(self, **overrides):
        builder = dict(MOBILE, target=self.target, check_ios_objects=self.inspect,
                       read=lambda *args: self.export)
        builder.update(overrides)
        with patch.dict(PREPARE.__globals__, run=self.create), \
                patch.object(runpy, "run_path", return_value=builder):
            PREPARE(Path("blasto"), self.work, self.output)

    def test_each_build_uses_the_matching_archive(self):
        self.prepare()
        app = self.output / "app"
        configs = app / "ios/Flutter"
        flags = (configs / "Blasto.xcconfig").read_text().splitlines()
        self.assertEqual(set(self.checked), set(MOBILE["IOS"]))
        for sdk, cpu, triple in [
            ("iphoneos", "arm64", "aarch64-apple-ios"),
            ("iphonesimulator", "arm64", "aarch64-apple-ios-sim"),
            ("iphonesimulator", "x86_64", "x86_64-apple-ios"),
        ]:
            self.assertIn(f"BLASTO_PRICE_TARGET[sdk={sdk}*][arch={cpu}] = {triple}", flags)
            self.assertEqual((app / "ios/Blasto" / triple / "libblasto.a").read_text(), triple)
        self.assertIn(f'OTHER_LDFLAGS = $(inherited) -Wl,-u,{SYMBOL} '
                      '"$(SRCROOT)/Blasto/$(BLASTO_PRICE_TARGET)/libblasto.a"', flags)
        self.assertIn("STRIP_STYLE = non-global", flags)
        for name in ("Debug", "Release"):
            self.assertEqual((configs / f"{name}.xcconfig").read_text(),
                             self.settings + '\n#include "Blasto.xcconfig"\n')
        for name in ("app/lib/main.dart", "app/test/check_prices.dart", "app/pubspec.lock",
                     "test/cases.dart", "lib/blasto_price.dart"):
            self.assertEqual((self.output / name).read_bytes(), (HERE / name).read_bytes())

    def test_rejects_a_changed_runner(self):
        self.settings = "// no Flutter settings"
        with self.assertRaisesRegex(SystemExit, "build settings"):
            self.prepare()
        self.assertEqual(self.checked, [])
        self.assertFalse(self.output.exists())

    def test_rejects_a_reference_instead_of_a_definition(self):
        self.export = f"0000000000000000         *UND* {SYMBOL}\n"
        with self.assertRaisesRegex(SystemExit, "Missing price export"):
            self.prepare()
        self.assertFalse(self.output.exists())

    def test_checks_the_header_across_architectures(self):
        def changed(*args):
            archive, header = self.target(*args)
            return archive, header + args[-1].encode()

        with self.assertRaisesRegex(SystemExit, "headers disagree"):
            self.prepare(target=changed)
        self.assertFalse(self.output.exists())

    def test_failed_archive_check_leaves_no_project(self):
        def wrong(*args):
            raise ValueError("Wrong CPU")

        with self.assertRaisesRegex(ValueError, "Wrong CPU"):
            self.prepare(check_ios_objects=wrong)
        self.assertFalse(self.output.exists())

    def test_cli_rejects_conflicts_and_keeps_existing_output(self):
        cmd = [sys.executable, "-I", SCRIPT, "--blasto", "unused", "--ios", self.output]
        for extra in (["--web", "web"], ["--android", "app"], ["--output", "out"], ["--flutter"]):
            result = subprocess.run(cmd + extra, capture_output=True, text=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("prepare iOS separately", result.stderr)
            self.assertFalse(self.output.exists())
        self.output.mkdir()
        keep = self.output / "menu"
        keep.write_text("tea")
        result = subprocess.run(cmd, capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn("new output folder", result.stderr)
        self.assertEqual(keep.read_text(), "tea")


if __name__ == "__main__":
    unittest.main()
