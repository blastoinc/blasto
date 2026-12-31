"""Manage a private copy of a trusted, locally built Blasto CLI. Python 3.11+."""

import argparse
import hashlib
import os
from pathlib import Path
import platform
import re
import shutil
import stat
import subprocess
import sys
import tempfile


LAYOUT = {
    "linux-x64": ((), "blasto"),
    "linux-arm64": ((), "blasto"),
    "win32-x64": (("AppData", "Local"), "blasto.exe"),
    "darwin-arm64": (("Library", "Application Support"), "blasto"),
}
ELF_MACHINE = {"linux-x64": 62, "linux-arm64": 183}
RECEIPT = "blasto-local.sha256"


def host():
    machine = platform.machine().lower()
    if sys.platform == "win32" and machine in ("amd64", "x86_64"):
        return "win32-x64"
    if sys.platform == "darwin" and machine == "arm64":
        return "darwin-arm64"
    if sys.platform == "linux" and machine == "x86_64":
        return "linux-x64"
    if sys.platform == "linux" and machine in ("aarch64", "arm64"):
        return "linux-arm64"
    raise ValueError("Use Linux x86-64 or ARM64, Windows x64 or Apple silicon with native Python.")


def plain(path, directory=False):
    info = path.lstat()
    reparse = getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    expected = stat.S_ISDIR if directory else stat.S_ISREG
    if reparse or not expected(info.st_mode):
        raise ValueError(f"Expected an ordinary {'folder' if directory else 'file'} at {path}")
    return info


def check_header(file, target):
    # Reject obvious packaging mistakes. A header alone cannot establish trust.
    header = file.read(64)
    if target in ELF_MACHINE:
        # Little-endian ELF64, fixed-address or position-independent, with an entry point.
        if (len(header) != 64 or header[:7] != b"\x7fELF\x02\x01\x01"
                or int.from_bytes(header[16:18], "little") not in (2, 3)
                or int.from_bytes(header[18:20], "little") != ELF_MACHINE[target]
                or int.from_bytes(header[20:24], "little") != 1
                or not any(header[24:32])):
            raise ValueError(f"Expected an ELF executable for {target}.")
    elif target == "darwin-arm64":
        if (len(header) < 32 or header[:8] != bytes.fromhex("cf fa ed fe 0c 00 00 01")
                or int.from_bytes(header[12:16], "little") != 2):
            raise ValueError("Expected an arm64 Mach-O executable.")
    else:
        offset = int.from_bytes(header[60:64], "little")
        if header[:2] != b"MZ" or not 64 <= offset <= 65536:
            raise ValueError("Expected a Windows executable.")
        file.seek(offset)
        image = file.read(26)
        flags = int.from_bytes(image[22:24], "little")
        if (image[:6] != b"PE\0\0\x64\x86" or image[24:] != b"\x0b\x02"
                or not flags & 2 or flags & 0x2000):
            raise ValueError("Expected an x64 PE executable.")


def digest(path, target):
    info = plain(path)
    if target != "win32-x64" and not info.st_mode & stat.S_IXUSR:
        raise ValueError("The build must be executable by its owner.")
    if info.st_mode & (stat.S_ISUID | stat.S_ISGID):
        raise ValueError("Expected a regular user build without special execution bits.")
    with path.open("rb") as file:
        check_header(file, target)
        file.seek(0)
        return hashlib.file_digest(file, "sha256").hexdigest()


def native_copy(source, destination):
    if sys.platform == "linux":
        # Copy only the file contents. Keep the installed executable private.
        with source.open("rb") as src, destination.open("xb") as dst:
            shutil.copyfileobj(src, dst)
        destination.chmod(0o700)
    elif sys.platform == "darwin":
        subprocess.run(["/bin/cp", "-p", str(source), str(destination)], check=True, env={})
    elif sys.platform == "win32":
        import ctypes
        from ctypes import wintypes
        copy = ctypes.WinDLL("kernel32", use_last_error=True).CopyFileW
        copy.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.BOOL]
        copy.restype = wintypes.BOOL
        if not copy(str(source), str(destination), True):
            raise ctypes.WinError(ctypes.get_last_error())
    else:
        raise ValueError("Unsupported host.")


class Installation:
    def __init__(self, home, target):
        self.target = target
        parents, self.name = LAYOUT[target]
        if not home.is_absolute() or home.drive.startswith("\\\\"):
            raise ValueError("Use a local home folder.")
        base = home
        plain(base, directory=True)
        for component in parents:
            base = base / component
            plain(base, directory=True)
        self.folder = base / (".blasto-local" if target in ELF_MACHINE else "Blasto Local")
        self.binary = self.folder / self.name
        self.receipt = self.folder / RECEIPT
        self.lock = base / ".blasto-local-lock"
        self.label = f"Blasto Local v1 {target}\n".encode("ascii")

    def contents(self, *hashes):
        return self.label + "".join(h + "\n" for h in hashes).encode("ascii")

    def current(self):
        try:
            plain(self.folder, directory=True)
        except FileNotFoundError:
            return None
        if {p.name for p in self.folder.iterdir()} != {self.name, RECEIPT}:
            raise ValueError("Unexpected folder contents. Leave other installations alone.")
        if plain(self.binary).st_nlink != 1 or plain(self.receipt).st_nlink != 1:
            raise ValueError("Refusing a linked installation file.")
        with self.receipt.open("rb") as file:
            record = file.read(256)
        # While replacing the executable either the old or the new copy may
        # be present. A subsequent command checks the one actually on disk.
        if not re.fullmatch(re.escape(self.label) + rb"(?:[0-9a-f]{64}\n){1,2}", record):
            raise ValueError("Unrecognized Blasto Local receipt.")
        actual = digest(self.binary, self.target)
        if actual.encode("ascii") not in record.splitlines()[1:]:
            raise ValueError("The installed compiler has changed.")
        return actual

    def apply(self, action, source=None, expected=None):
        # Never wait on or remove another process's lock.
        self.lock.mkdir(mode=0o700)
        try:
            old = self.current()
            if action == "uninstall":
                if old is not None:
                    self.binary.unlink()
                    self.receipt.unlink()
                    self.folder.rmdir()
                return None
            if action == "verify":
                if old is None:
                    raise ValueError("No local installation to verify.")
                return old
            if action not in ("install", "upgrade") or source is None or source.name != self.name:
                raise ValueError(f"Choose a local build named {self.name}.")
            if old is None and action == "upgrade":
                raise ValueError("Run install first.")
            if source.drive.startswith("\\\\"):
                raise ValueError("Use a local compiler file.")
            new = digest(source, self.target)
            if expected is not None and expected.lower() != new:
                raise ValueError("The source SHA-256 does not match.")
            if old == new:
                # An interrupted final rename can leave the transition receipt.
                if self.receipt.read_bytes() != self.contents(old):
                    with tempfile.TemporaryDirectory(dir=self.folder.parent) as temp:
                        single = Path(temp) / RECEIPT
                        single.write_bytes(self.contents(old))
                        os.replace(single, self.receipt)
                return old
            if old is not None and action != "upgrade":
                raise ValueError("A different build is installed. Use upgrade.")
            self.stage(source, old, new)
            return new
        finally:
            self.lock.rmdir()

    def stage(self, source, old, new):
        # Same filesystem for every rename. Only the fresh, private staging
        # folder gets automatic cleanup. Never recursively delete an install.
        with tempfile.TemporaryDirectory(dir=self.folder.parent, prefix=".blasto-stage-") as temp:
            stage = Path(temp) / "new"
            stage.mkdir(mode=0o700)
            binary = stage / self.name
            receipt = stage / RECEIPT
            native_copy(source.absolute(), binary)
            if digest(binary, self.target) != new:
                raise ValueError("The copy differs from the checked source.")
            receipt.write_bytes(self.contents(new))
            if self.current() != old:
                raise ValueError("The installation changed during staging.")
            if old is None:
                stage.rename(self.folder)
                return
            # Keep a valid receipt across the atomic replacement, even if
            # Windows refuses to replace an executable that is still in use.
            transition = Path(temp) / "transition"
            transition.write_bytes(self.contents(old, new))
            previous = Path(temp) / "previous"
            previous.write_bytes(self.receipt.read_bytes())
            os.replace(transition, self.receipt)
            try:
                os.replace(binary, self.binary)
            except OSError:
                os.replace(previous, self.receipt)
                raise
            os.replace(receipt, self.receipt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for action in ("install", "upgrade"):
        command = commands.add_parser(action)
        command.add_argument("source", type=Path)
        command.add_argument("--sha256", help="expected digest of the executable")
    commands.add_parser("verify")
    commands.add_parser("uninstall")
    args = parser.parse_args()
    try:
        install = Installation(Path.home(), host())
        value = install.apply(args.action, getattr(args, "source", None), getattr(args, "sha256", None))
        if value is None:
            print("No Blasto Local copy remains.")
        else:
            print(install.binary)
            print("SHA-256", value)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Blasto Local: {error}\n")


if __name__ == "__main__":
    main()
