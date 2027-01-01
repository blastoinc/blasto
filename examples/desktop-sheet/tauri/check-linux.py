"""Exercise a built Stemline binary on a private Linux display and profile."""

from contextlib import contextmanager
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time


def isolated(binary):
    with tempfile.TemporaryDirectory(prefix="stemline-") as home:
        environment = {
            "HOME": home, "XDG_RUNTIME_DIR": home, "GDK_BACKEND": "x11",
            "PATH": os.environ["PATH"], "LANG": "C.UTF-8",
        }
        subprocess.run([
            "xvfb-run", "-a", "-s", "-screen 0 1200x900x24 -nolisten tcp",
            "dbus-run-session", "--", "timeout", "-k", "5", "180",
            sys.executable, "-I", "-c",
            'import runpy, sys; runpy.run_path(sys.argv[1])["check"](sys.argv[2])',
            __file__, str(binary),
        ], env=environment, check=True)


def xdo(*args):
    return subprocess.check_output(["xdotool", *args], text=True, timeout=10).strip()


def check(binary):
    import gi
    gi.require_version("Atspi", "2.0")
    gi.require_version("Gtk", "3.0")
    gi.require_version("Gdk", "3.0")
    from gi.repository import Atspi, Gdk, GLib, Gtk

    # This process owns the clipboard on the private Xvfb display.
    clipboard = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)

    def paste(text):
        clipboard.set_text(text, -1)
        xdo("key", "ctrl+v")

    Atspi.init()
    Atspi.set_timeout(2000, 3000)
    desktop = Atspi.get_desktop(0)

    def walk(node):
        if node is None:
            return
        yield node
        for index in range(node.get_child_count()):
            yield from walk(node.get_child_at_index(index))

    def read():
        values = set()
        cells = {}
        # Match the new process after restart, even if AT-SPI still lists the old one.
        for index in range(desktop.get_child_count()):
            root = desktop.get_child_at_index(index)
            if root and root.get_process_id() == app.pid:
                break
        else:
            return values, cells
        for node in walk(root):
            if node.get_name() == "Save sheet":
                enabled = node.get_state_set().contains(Atspi.StateType.ENABLED)
                values.add("enabled" if enabled else "disabled")
            if "Text" in node.get_interfaces():
                value = Atspi.Text.get_text(node, 0, -1)
                if node.get_role() == Atspi.Role.ENTRY:
                    cells[node.get_name()] = value
                    value = node.get_name() + "=" + value
                values.add(value)
        return values, cells

    def expect(*wanted, sheet=None):
        loop = GLib.MainLoop()
        deadline = time.monotonic() + 35
        while time.monotonic() < deadline:
            if app.poll() is not None:
                raise RuntimeError(f"Worksheet exited with status {app.returncode}")
            # Serve clipboard requests while waiting between accessibility reads.
            GLib.timeout_add(250, loop.quit)
            loop.run()
            try:
                values, cells = read()
            except GLib.Error:  # WebKit can replace a subtree during loading.
                values = set()
                continue
            if values.issuperset(wanted):
                if sheet is not None:
                    if cells != sheet:
                        changed = {key for key in cells.keys() | sheet.keys() if cells.get(key) != sheet.get(key)}
                        raise RuntimeError(f"Unexpected worksheet cells: {sorted(changed)}")
                    wanted += ("and all 18 cells",)
                print("Checked", *wanted, flush=True)
                return cells
        raise RuntimeError(f"Missing worksheet values: {sorted(set(wanted) - values)}")

    @contextmanager
    def launch():
        process = subprocess.Popen([binary])
        try:
            yield process
        finally:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
                raise

    def focus():
        window = xdo("search", "--all", "--onlyvisible", "--pid", str(app.pid),
                     "--name", "^Stemline$")
        xdo("windowfocus", "--sync", window)

    edited = ("B1 Bunches=9", "C2 Price in dollars=9.75", "36", "$368.00", "enabled")
    rows = "2\t10.00\n3\t4.50"

    with launch() as app:
        sample = expect("B1 Bunches=6", "33", "$324.50", "enabled")
        if len(sample) != 18:
            raise RuntimeError("Expected 18 editable cells")
        focus()
        paste("2\t10.00\n3\t4.505")
        expect("Paste canceled. C2 · Enter a price from 0 to 999.99 with up to two decimal places.",
               "33", "$324.50", "enabled", sheet=sample)
        xdo("key", "9", "Return")
        expect(*edited)
        xdo("key", "Right")
        xdo("type", "--delay", "80", "8.999")
        expect("C2 Price in dollars=8.999", "disabled")
        xdo("key", "Escape")
        expect(*edited)
        xdo("key", "ctrl+s")
        saved = {**sample, "B1 Bunches": "9"}
        expect("Saved on this device.", sheet=saved)

    pasted = {**saved, "B1 Bunches": "2", "C1 Price in dollars": "10.00",
              "B2 Bunches": "3", "C2 Price in dollars": "4.50"}
    # Close once without saving. Only the explicit save should replace the edit.
    for save in (False, True):
        with launch() as app:
            expect(*edited, sheet=saved)
            focus()
            paste(rows)
            expect("24", "$193.00", "enabled", sheet=pasted)
            if save:
                xdo("key", "ctrl+s")
                expect("Saved on this device.")

    with launch() as app:
        expect("24", "$193.00", "enabled", sheet=pasted)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 check-linux.py PATH_TO_STEMLINE_SHEET")
    isolated(Path(sys.argv[1]).resolve(strict=True))
