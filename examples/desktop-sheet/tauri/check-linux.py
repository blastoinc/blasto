"""Exercise a built Stemline binary on a private Linux display and profile."""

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
    from gi.repository import Atspi, GLib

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
        # Match the new process after restart, even if AT-SPI still lists the old one.
        for index in range(desktop.get_child_count()):
            root = desktop.get_child_at_index(index)
            if root and root.get_process_id() == app.pid:
                break
        else:
            return values
        for node in walk(root):
            if node.get_name() == "Save sheet":
                enabled = node.get_state_set().contains(Atspi.StateType.ENABLED)
                values.add("enabled" if enabled else "disabled")
            if "Text" in node.get_interfaces():
                value = Atspi.Text.get_text(node, 0, -1)
                if node.get_role() == Atspi.Role.ENTRY:
                    value = node.get_name() + "=" + value
                values.add(value)
        return values

    def expect(*wanted):
        deadline = time.monotonic() + 35
        while time.monotonic() < deadline:
            if app.poll() is not None:
                raise RuntimeError(f"Worksheet exited with status {app.returncode}")
            try:
                values = read()
            except GLib.Error:  # WebKit can replace a subtree during loading.
                values = set()
            if values.issuperset(wanted):
                print("Checked", *wanted, flush=True)
                return
            time.sleep(0.25)
        raise RuntimeError(f"Missing worksheet values: {sorted(set(wanted) - values)}")

    edited = ("B1 Bunches=9", "C2 Price in dollars=9.75", "36", "$368.00", "enabled")
    for restart in (False, True):
        app = subprocess.Popen([binary])
        try:
            if restart:
                expect(*edited)
                return
            expect("B1 Bunches=6", "33", "$324.50", "enabled")
            window = xdo("search", "--all", "--onlyvisible", "--pid", str(app.pid),
                         "--name", "^Stemline$")
            xdo("windowfocus", "--sync", window)
            xdo("key", "9", "Return")
            expect(*edited)
            xdo("key", "Right")
            xdo("type", "--delay", "80", "8.999")
            expect("C2 Price in dollars=8.999", "disabled")
            xdo("key", "Escape")
            expect(*edited)
            xdo("key", "ctrl+s")
            expect("Saved on this device.")
        finally:
            app.terminate()
            try:
                app.wait(timeout=10)
            except subprocess.TimeoutExpired:
                app.kill()
                app.wait()
                raise


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 check-linux.py PATH_TO_STEMLINE_SHEET")
    isolated(Path(sys.argv[1]).resolve(strict=True))
