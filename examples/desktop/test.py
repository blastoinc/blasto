"""Package the calculator, check its native calls and optionally exercise Tk."""
import argparse
from pathlib import Path
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


HERE = Path(__file__).resolve().parent
compiler = None
gui = False


def python(script, *args, cwd):
    return subprocess.run([sys.executable, "-I", script, *args], cwd=cwd,
                          capture_output=True, text=True)


class Desktop(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if compiler is None:
            raise unittest.SkipTest("run test.py with --blasto")
        temp = TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.folder = Path(temp.name)
        cls.output = cls.folder / "Sale price"
        cls.script = cls.output / "price.py"
        built = cls.package()
        if built.returncode:
            raise RuntimeError(built.stderr)
        cls.app = runpy.run_path(str(cls.script))

    @classmethod
    def package(cls):
        return python(HERE / "package.py", "--blasto", compiler, cls.output, cwd=cls.folder)

    def test_checks_packaged_library_only(self):
        self.assertTrue((self.output / "native" / "blasto.h").is_file())
        # The working directory can contain a file with the same name.
        (self.folder / "libblasto.so").write_bytes(b"not a library")
        check = python(self.script, "--check", cwd=self.folder)
        self.assertEqual(check.returncode, 0, check.stderr)
        self.assertEqual(check.stdout, "$4.00\n")
        # Keep the original package intact. Test a separate incomplete copy.
        for issue in ("binding", "linked-binding", "missing", "directory", "library", "damaged"):
            incomplete = self.folder / issue
            incomplete.mkdir()
            script = incomplete / "price.py"
            script.write_bytes(self.script.read_bytes())
            binding = incomplete / "blasto_price.py"
            if issue == "linked-binding":
                binding.symlink_to(self.output / binding.name)
            elif issue != "binding":
                binding.write_bytes((self.output / binding.name).read_bytes())
            kit = incomplete / "native"
            if issue in ("binding", "linked-binding"):
                kit.mkdir()
                library = kit / "libblasto.so"
                library.write_bytes((self.output / "native" / library.name).read_bytes())
            elif issue == "directory":
                kit.symlink_to(self.output / "native")
            elif issue in ("library", "damaged"):
                kit.mkdir()
                library = kit / "libblasto.so"
                if issue == "library":
                    library.symlink_to(self.output / "native" / library.name)
                else:
                    library.write_bytes(b"not a library")
            check = python(script, "--check", cwd=self.folder)
            self.assertNotEqual(check.returncode, 0)
            self.assertEqual(check.stderr.strip(), self.app["REBUILD"])

    def test_no_overwrite(self):
        marker = self.output / "keep"
        marker.write_text("untouched")
        refused = self.package()
        self.assertNotEqual(refused.returncode, 0)
        self.assertIn("new output folder", refused.stderr)
        self.assertEqual(marker.read_text(), "untouched")

    def test_606_prices_and_bounds(self):
        price = self.app["load_price"]()
        for cents in (0, 1, 99, 100, 101, 2**32 - 1):
            amount = f"{cents // 100}.{cents % 100:02d}"
            for pct in range(101):
                due = cents * (100 - pct) // 100
                self.assertEqual(self.app["quote"](price, amount, str(pct)), (due, cents - due))
        for version, amount, pct, status in [(2, 500, 20, 1), (1, -1, 0, 2),
                                             (1, 2**32, 0, 2), (1, 500, 101, 2)]:
            result = price(version, amount, pct)
            self.assertEqual((result.status, result.value), (status, 0))

    def test_bad_input_stays_in_the_host(self):
        for amount in ("", "-1", "1.234", "1e6", "42,000", "42949672.96", "9" * 200):
            with self.assertRaises(self.app["InvalidInput"]):
                self.app["quote"](None, amount, "20")
        for pct in ("", "-1", "1.2", "101", "9" * 200):
            with self.assertRaises(self.app["InvalidInput"]):
                self.app["quote"](None, "5", pct)
        for status in (1, 2, 3, 99):
            with self.assertRaises(RuntimeError):
                self.app["quote"](lambda *_: self.app["Result"](status, 0), "5", "20")

    def test_keyboard(self):
        if not gui:
            self.skipTest("add --gui with a working display")
        root = self.app["tk"].Tk()
        self.addCleanup(root.destroy)
        view = self.app["Calculator"](root, self.app["load_price"]())
        root.update()
        root.focus_force()
        view.reset()
        root.update()

        def press(key):
            root.focus_get().event_generate(f"<{key}>")
            root.update()

        self.assertEqual(view.total["text"], "$4.00")
        self.assertEqual(root.focus_get(), view.inputs[0])
        view.amount.set("1.01")
        self.assertEqual(view.total["text"], "-")
        press("Tab")
        self.assertEqual(root.focus_get(), view.inputs[1])
        view.discount.set("101")
        press("Return")
        self.assertEqual(view.invalid, view.inputs[1])
        self.assertTrue(view.inputs[1].selection_present())
        self.assertIn("0 to 100", view.status["text"])
        view.discount.set("100")
        press("Return")
        self.assertEqual(view.total["text"], "$0.00")
        self.assertEqual(view.saved["text"], "You save $1.01")
        press("Tab")
        self.assertEqual(root.focus_get(), view.calculate)
        press("Tab")
        self.assertEqual(root.focus_get(), view.restore)
        press("Return")
        self.assertEqual(view.total["text"], "$4.00")
        view.amount.set("-1")
        view.calculate.invoke()
        root.update()
        self.assertEqual(root.focus_get(), view.inputs[0])
        press("Escape")
        self.assertEqual(view.total["text"], "$4.00")
        self.assertEqual(view.status["fg"], self.app["MUTED"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", type=Path, required=True)
    parser.add_argument("--gui", action="store_true")
    args = parser.parse_args()
    compiler, gui = args.blasto.resolve(), args.gui
    unittest.main(argv=[sys.argv[0]], verbosity=2)
