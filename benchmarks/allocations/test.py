"""Compare the instrumented executable with a release build on the same host."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
CLI = Path(sys.argv[1]).resolve()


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
    assert report["peak_bytes"] >= max(report["initial_bytes"], report["final_bytes"])
    assert report["requested_bytes"] >= report["peak_bytes"] - report["initial_bytes"]
    assert report["allocations"] > 0
    return report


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
print("Three release outputs and three failure paths passed.")
print(json.dumps({"small": small, "large": large}, indent=2))
