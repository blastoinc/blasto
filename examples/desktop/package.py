"""Build a fresh host folder containing the Tk app and its native price kit."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", required=True, type=Path, help="path to the source-built CLI")
    parser.add_argument("output", type=Path, help="new app folder in an existing directory")
    args = parser.parse_args()
    if sys.platform not in ("linux", "darwin", "win32"):
        parser.error("build the app on Linux, macOS or Windows")
    if args.output.exists() or args.output.is_symlink():
        parser.error("choose a new output folder")
    if not args.output.parent.is_dir():
        parser.error("the output folder's parent must already exist")
    here = Path(__file__).resolve().parent
    source = here.parent / "native" / "price.blasto"
    compiler = args.blasto.resolve()
    if not compiler.is_file():
        parser.error("give the path to the source-built Blasto compiler")
    try:
        with TemporaryDirectory(dir=args.output.parent) as temp:
            app = Path(temp).resolve()
            for name in ("price.py", "blasto_price.py"):
                shutil.copyfile(here / name, app / name)
            subprocess.run([compiler, "build", source, "--emit=native", "--release",
                            "--function", "price", "-o", app / "native"], check=True)
            subprocess.run([sys.executable, "-I", app / "price.py", "--check"], check=True)
            # copytree creates the destination exclusively, including after a race.
            shutil.copytree(app, args.output)
    except subprocess.CalledProcessError:
        sys.exit("Could not build or check the app. Check the compiler and Python prerequisites.")
    except OSError as error:
        sys.exit(f"Could not create the app folder. {error}")
    print(f"Built {args.output}")


if __name__ == "__main__":
    main()
