"""Compare the instrumented executable with a release build on the same host."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
CLI = Path(sys.argv[1]).resolve()


def check_balance(report):
    for unit, added, removed in [
        ("bytes", "requested_bytes", "released_bytes"),
        ("blocks", "allocations", "deallocations"),
    ]:
        initial = report["initial_" + unit]
        peak = report["peak_" + unit]
        final = report["final_" + unit]
        assert initial + report[added] == final + report[removed], report
        assert max(initial, final) <= peak <= initial + report[added], report


def check_resize():
    # Keep both buffers live through a grow and a shrink. No I/O during measurement.
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        shutil.copyfile(HERE / "driver.rs", root / "driver.rs")
        (root / "input.rs").write_text("""
use std::hint::black_box;

pub(super) fn measure_main() {
    let mut drink = Vec::with_capacity(8);
    drink.extend_from_slice(b"tea");
    let other = vec![0u8; 16];
    black_box((&drink, &other));
    drink.reserve_exact(29);
    black_box((&drink, &other));
    drink.shrink_to_fit();
    black_box((&drink, &other));
}
""")
        subprocess.run(["rustc", "--edition=2021", "-O", "-C", "overflow-checks=yes",
                        "driver.rs", "-o", "measure"], cwd=root, check=True)
        result = subprocess.run([root / "measure"], capture_output=True, check=True, timeout=10)
    report = json.loads(result.stderr)
    check_balance(report)
    assert report["allocations"] == report["deallocations"] == 2, report
    assert report["reallocations"] == 2, report
    assert report["requested_bytes"] == report["released_bytes"] == 8 + 16 + 32 + 3, report
    assert report["peak_bytes"] == report["initial_bytes"] + 48, report
    assert report["peak_blocks"] == report["initial_blocks"] + 2, report


def run(source, *args, data=b"", success=True):
    result = subprocess.run(
        [sys.executable, "-I", HERE / "run.py", "--blasto", CLI, source, *args],
        input=data, capture_output=True, timeout=90,
    )
    if not success:
        assert result.returncode != 0 and b'"requested_bytes"' not in result.stderr, result
        return
    assert result.returncode == 0, result.stderr
    with tempfile.TemporaryDirectory() as folder:
        binary = Path(folder) / "control"
        subprocess.run([CLI, "build", source, "--release", "-o", binary], check=True)
        expected = subprocess.run([binary, *args], input=data, capture_output=True, check=True)
        assert result.stdout == expected.stdout
    report = json.loads(result.stderr.splitlines()[-1])
    check_balance(report)
    assert report["allocations"] > 0
    return report


check_resize()
with tempfile.TemporaryDirectory(prefix="blasto tests ") as folder:
    src = Path(folder) / "price.blasto"
    src.write_text("function main(n: u8): void { console.log(n + 1); }")
    run(src, "4")
    run(src, "255", success=False)
    run(src, "no", success=False)
    src.write_text("function main(")
    run(src, success=False)

guests = HERE.parents[1] / "examples" / "guests.blasto"
small = run(guests, data=b"Mia,Jo,Lee\n")
large = run(guests, data=b"Mia,Jo,Lee," * 200 + b"Sam\n")
assert large["requested_bytes"] > small["requested_bytes"]
assert large["allocations"] > small["allocations"]
assert large["deallocations"] > small["deallocations"]
print("Two buffers, three release outputs and three failure paths passed.")
print(json.dumps({"small": small, "large": large}, indent=2))
