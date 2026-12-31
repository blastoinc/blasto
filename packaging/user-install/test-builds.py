"""Install, run, upgrade and remove two trusted builds in a temporary home."""

import argparse
import hashlib
import os
from pathlib import Path
import runpy
import subprocess
import tempfile


HERE = Path(__file__).resolve().parent
MARKET = HERE.parents[1] / "examples" / "market" / "main.blasto"
tool = runpy.run_path(str(HERE / "install.py"))


def checksum(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def output(binary, *args):
    result = subprocess.run(
        [binary, *args], check=True, text=True, stdout=subprocess.PIPE,
        timeout=120, env={**os.environ, "CARGO_NET_OFFLINE": "true"},
    )
    return result.stdout.strip()


def check(first, second):
    target = tool["host"]()
    hashes = [checksum(first), checksum(second)]
    if hashes[0] == hashes[1]:
        raise ValueError("Choose two different builds to exercise the upgrade.")
    with tempfile.TemporaryDirectory() as root:
        home = Path(root).absolute() / "Test user"
        parent = home.joinpath(*tool["LAYOUT"][target][0])
        parent.mkdir(parents=True)
        sibling = parent / "unrelated.txt"
        sibling.write_bytes(b"keep")
        # Pass the home directly so even a different profile lookup on a host
        # cannot direct the installer to the user's actual installation.
        app = tool["Installation"](home, target)
        for action, source, expected in zip(
            ("install", "upgrade"), (first, second), hashes, strict=True
        ):
            app.apply(action, source, expected)
            if app.apply("verify") != expected or checksum(app.binary) != expected:
                raise RuntimeError(f"{action} did not keep the expected build")
            version = output(app.binary, "--version")
            if not version.startswith("blasto ") or version != output(source, "--version"):
                raise RuntimeError(f"{action} returned the wrong compiler version")
            if output(app.binary, "run", MARKET, "--", "3") != "375":
                raise RuntimeError(f"{action} returned the wrong market price")
            print(f"{target} {action} passed with {version} and 375 cents")

        app.apply("uninstall")
        if list(parent.iterdir()) != [sibling] or sibling.read_bytes() != b"keep":
            raise RuntimeError("Uninstall left files behind or changed a neighbor")
        if [checksum(first), checksum(second)] != hashes:
            raise RuntimeError("A source build changed")
        print(f"{target} uninstall preserved unrelated files and both builds")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first", type=Path)
    parser.add_argument("second", type=Path)
    args = parser.parse_args()
    check(args.first.absolute(), args.second.absolute())
