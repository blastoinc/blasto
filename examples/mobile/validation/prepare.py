"""Build the price package and prepare a local test project. No target is started."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from textwrap import indent


HERE = Path(__file__).resolve().parent
MOBILE = HERE.parent
JAVA = Path("src/androidTest/java/dev/blasto/validation")
SWIFT = Path("Sources/PriceValidation/Price.swift")
XCTEST = Path("Tests/PriceValidationTests/PriceBridgeTests.swift")


def stage(platform, project):
    """Reuse the same inputs and expected results as the original host checks."""
    if platform == "android":
        for name in ("settings.gradle", "build.gradle", "gradle.properties",
                     "src/main/AndroidManifest.xml", JAVA / "PriceBridgeTest.java"):
            destination = project / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(HERE / "android" / name, destination)
        checks = (MOBILE / "tests/PriceCheck.java").read_text(encoding="utf-8")
        (project / JAVA / "PriceCheck.java").write_text(
            "package dev.blasto.validation;\n\n" + checks, encoding="utf-8")
        (project / "libs").mkdir()
        return project / "libs/price.aar"

    project.mkdir()
    shutil.copyfile(HERE / "ios/Package.swift", project / "Package.swift")
    adapter = (MOBILE.parent / "native/Price.swift").read_text(encoding="utf-8")
    (project / SWIFT.parent).mkdir(parents=True)
    (project / SWIFT).write_text("import BlastoPrice\n" + adapter, encoding="utf-8")
    checks = (MOBILE / "tests/main.swift").read_text(encoding="utf-8")
    (project / XCTEST.parent).mkdir(parents=True)
    (project / XCTEST).write_text(
        "import XCTest\nimport BlastoPrice\n@testable import PriceValidation\n\n"
        "final class PriceBridgeTests: XCTestCase {\n"
        "    func testPricesBoundsAndRecovery() throws {\n"
        + indent(checks, "        ") + "\n    }\n}\n", encoding="utf-8")
    return project / "BlastoPrice.xcframework"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("platform", choices=("android", "ios"))
    parser.add_argument("--blasto", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not args.output.parent.is_dir() or args.output.exists() or args.output.is_symlink():
        parser.error("choose a new project folder under an existing directory")
    with TemporaryDirectory(dir=args.output.parent) as tmp:
        project = Path(tmp) / "project"
        package = stage(args.platform, project)
        subprocess.run([sys.executable, "-I", MOBILE / "package.py", args.platform,
                        "--blasto", args.blasto.resolve(), "--output", package], check=True)
        shutil.copytree(project, args.output)
    print(f"Prepared {args.output}. No device tests have run.")


if __name__ == "__main__":
    main()
