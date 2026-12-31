"""Report native allocation counts for a trusted, standalone Blasto CLI."""
import argparse
from pathlib import Path
import shutil
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", type=Path, required=True)
    parser.add_argument("source", type=Path)
    parser.add_argument("args", nargs=argparse.REMAINDER)
    options = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="blasto profile ") as folder:
        root = Path(folder)
        source = root / "input.rs"
        program = root / "measure"
        subprocess.run([options.blasto.resolve(), "build", options.source.resolve(),
                        "--emit=rust", "--release", "-o", source], check=True,
                       stdout=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
        # Append after the generated lines to preserve diagnostic locations.
        with source.open("a", encoding="utf-8") as output:
            output.write("\npub(super) fn measure_main() { main() }\n")
        shutil.copyfile(Path(__file__).with_name("driver.rs"), root / "driver.rs")
        subprocess.run(["rustc", "--edition=2021", "-O", "-C", "overflow-checks=yes",
                        "driver.rs", "-o", program], cwd=root, check=True,
                       stdin=subprocess.DEVNULL)
        return subprocess.run([program, *options.args]).returncode


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
