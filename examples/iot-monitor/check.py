"""Check the Blasto rule and Linux serial monitor using synthetic input."""
import argparse
import json
import os
from pathlib import Path
import pty
import select
import shutil
import signal
import subprocess
import termios
import time
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "warning.blasto"
SPEC = HERE / "warning.blastospec"
WASI = HERE.parents[1] / "tests/wasi.mjs"


def run(*args, data=b"", status=0):
    result = subprocess.run(args, input=data, capture_output=True, timeout=90)
    if result.returncode != status:
        raise RuntimeError(f"{args} returned {result.returncode}: {result.stderr!r}")
    return result.stdout


def check_targets(cli, work):
    run(cli, "spec", "check", SPEC)
    run(cli, "spec", "check", HERE / "monitor.blastospec")
    spec = json.loads(SPEC.read_text())
    for target in ("blasto-native", "blasto-wasi"):
        wasm = target == "blasto-wasi"
        options = ["--target", "wasm32-wasip1"] if wasm else []
        binary = work / ("sample.wasm" if wasm else "sample")
        run(cli, "test", SOURCE, *options)
        run(cli, "build", SOURCE, "--release", *options, "-o", binary)
        command = ["node", "--no-warnings", WASI, binary] if wasm else [binary]
        # Version 2 specs use unsigned inputs. Test the signed boundary here too.
        assert run(*command, "-41") == b"2\n"
        assert run(*command, "-40") == b"0\n"
        report = {key: spec[key] for key in ("version", "operation", "revision", "inputs", "output")}
        report.update(target=target, results=[])
        for case in spec["examples"]:
            actual = int(run(*command, str(case["inputs"]["celsius"])))
            report["results"].append({"id": case["id"], "inputs": case["inputs"], "actual": actual})
        path = work / (target + ".json")
        path.write_text(json.dumps(report))
        run(cli, "spec", "check", SPEC, "--target", target, "--results", path)
        print(target, "passed the inline tests, signed boundaries and six warning examples.")


def build(cli, kit):
    run(cli, "build", SOURCE, "--emit=native", "--function", "warning", "--release", "-o", kit)
    monitor = kit / "monitor"
    run("cc", "-std=c11", "-Wall", "-Wextra", "-Werror", "-O2", "-I", kit, HERE / "monitor.c",
        "-L", kit, "-lblasto", "-Wl,-rpath,$ORIGIN", "-o", monitor)
    return monitor


def build_arm64(cli, kit):
    run(cli, "build", SOURCE, "--emit=native", "--function", "warning", "--release",
        "--target", "aarch64-unknown-linux-gnu", "-o", kit)
    monitor = kit / "monitor"
    run("aarch64-linux-gnu-gcc", "-std=c11", "-Wall", "-Wextra", "-Werror", "-O2", "-static",
        "-I", kit, HERE / "monitor.c", kit / "libblasto.a", "-ldl", "-lpthread", "-lm", "-o", monitor)
    return monitor


def check_rule_failure(work):
    # Simulate a library error and an unexpected result. Neither is warning-off.
    faulty = b"""
    #include "blasto.h"
    BlastoResult blasto_v1_i16_to_u8_warning(uint32_t version, int64_t degrees) {
        if (degrees == 29) return (BlastoResult){BLASTO_CALCULATION_ERROR, 0};
        return (BlastoResult){BLASTO_OK, 3};
    }
    """
    program = work / "faulty"
    run("cc", "-std=c11", "-I", work / "kit", HERE / "monitor.c", "-x", "c", "-", "-o", program,
        data=faulty)
    for data in (b"T=29\n", b"T=30\n"):
        assert not run(program, data=data, status=1)


def check_stream(command):
    frames = b"".join(f"T={n}\n".encode() for n in range(-999, 1000))
    lines = run(*command, data=frames).splitlines()
    assert len(lines) == 1999
    for n, line in enumerate(lines, -999):
        reading = json.loads(line)
        if -40 <= n <= 125:
            assert reading["celsius"] == n and reading["warning"] is (n >= 30)
        else:
            assert reading == {"error": "range"}
    invalid = [b"", b"29", b"T=", b"T=005", b"T=+30", b"T=-0", b"T= 30", b"T=30.0",
               b"T=30\x00", b"T=30\xff", b"T=1000", b"T=2\r9", b"T=1\r\r"]
    data = b"".join(frame + b"\n" for frame in invalid)
    data += b"x" * 1048576 + b"T=30\nT=29\r\nT=3"
    assert list(map(json.loads, run(*command, data=data).splitlines())) == (
        [{"error": "syntax"}] * len(invalid)
        + [{"error": "too_long"}, {"celsius": 29, "warning": False}, {"error": "truncated"}]
    )
    assert not run(*command, "--device", SOURCE, status=1)
    print("Stream passed 1,999 numbers, malformed data, a 1 MiB frame and recovery.")


def read_line(stream):
    deadline = time.monotonic() + 5
    line = bytearray()
    while len(line) < 128:
        if not select.select([stream], [], [], max(0, deadline - time.monotonic()))[0]:
            raise TimeoutError("No monitor reply")
        byte = stream.read(1)
        if not byte:
            raise EOFError("Monitor stopped")
        if byte == b"\n":
            return bytes(line)
        line.extend(byte)
    raise ValueError("Unexpected monitor output")


def check_idle(command):
    for value in ("", "0", "-1", "+1", " 1", "01", "1.5", "60001", "9" * 100):
        assert not run(*command, "--idle-ms", value, status=2)
    assert not run(*command, "--idle-ms", status=2)
    assert not run(*command, "--idle-ms", "1", "--idle-ms", "2", status=2)
    for value in ("1", "60000"):
        # Provide immediate EOF even if the parent gets descheduled at startup.
        result = subprocess.run([*command, "--idle-ms", value], stdin=subprocess.DEVNULL,
                                capture_output=True, timeout=5, check=True)
        assert not result.stdout

    started = time.monotonic()
    with subprocess.Popen([*command, "--idle-ms", "150"], bufsize=0, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE) as child:
        try:
            def expect_idle():
                assert json.loads(read_line(child.stdout)) == {"error": "idle"}

            expect_idle()
            assert time.monotonic() - started >= 0.14
            assert not select.select([child.stdout], [], [], 0.35)[0]
            child.stdin.write(b"T=3")
            expect_idle()
            child.stdin.write(b"0\n")
            assert json.loads(read_line(child.stdout)) == {"celsius": 30, "warning": True}
            expect_idle()
            child.stdin.write(b"abcdefgh")
            expect_idle()
            child.stdin.write(b"T=29\nT=2")
            assert json.loads(read_line(child.stdout)) == {"error": "too_long"}
            expect_idle()
            child.stdin.close()
            assert child.wait(timeout=5) == 0
            assert child.stdout.read() == b'{"error":"truncated"}\n'
            assert not child.stderr.read()
        finally:
            if child.poll() is None:
                child.kill()
    print("Idle checks passed startup, one event per gap, split frames, overflow and EOF.")


def check_serial(command, disconnect=False, idle=False):
    master, slave = pty.openpty()
    before = termios.tcgetattr(slave)
    try:
        args = [*command, "--device", os.ttyname(slave)]
        if idle:
            args += ["--idle-ms", "650"]  # Longer than one shutdown poll.
        with subprocess.Popen(args, bufsize=0,
                              stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as child:
            try:
                assert read_line(child.stderr) == b"Serial input ready."
                if disconnect:
                    os.close(master)
                    master = None
                    assert child.wait(timeout=5) == 1
                    assert not child.stdout.read()
                    print("A disconnected input stops the monitor.")
                    return
                attrs = termios.tcgetattr(slave)
                assert attrs[4:6] == [termios.B9600, termios.B9600]
                assert attrs[2] & termios.CSIZE == termios.CS8
                assert not attrs[2] & (termios.PARENB | termios.CSTOPB | termios.CRTSCTS)
                assert not attrs[3] & (termios.ICANON | termios.ECHO)
                assert not attrs[0] & (termios.IXON | termios.IXOFF)
                if idle:
                    assert json.loads(read_line(child.stdout)) == {"error": "idle"}
                started = time.monotonic()
                os.write(master, b"T=2")
                if idle:
                    assert json.loads(read_line(child.stdout)) == {"error": "idle"}
                    assert time.monotonic() - started >= 0.64
                assert not select.select([child.stdout, master], [], [], 0.75)[0]
                os.write(master, b"9\r\nT=30\nT=31\nT=abc\nT=126\nT=-40\n")
                for expected in ({"celsius": 29, "warning": False}, {"celsius": 30, "warning": True},
                                 {"celsius": 31, "warning": True}, {"error": "syntax"},
                                 {"error": "range"}, {"celsius": -40, "warning": False}):
                    assert json.loads(read_line(child.stdout)) == expected
                child.send_signal(signal.SIGINT)
                assert child.wait(timeout=5) == 0
                assert termios.tcgetattr(slave) == before
            finally:
                if child.poll() is None:
                    child.kill()
    finally:
        if master is not None:
            os.close(master)
        os.close(slave)
    print("Pseudo-terminal passed 9600 8N1, split and combined frames, recovery and settings restore.",
          "Idle reporting enabled." if idle else "Default mode.")


def check_monitor(*command):
    check_stream(command)
    check_idle(command)
    check_serial(command)
    check_serial(command, idle=True)
    check_serial(command, disconnect=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blasto", type=Path, required=True)
    parser.add_argument("--output", type=Path, help="copy the tested monitor and library to a new folder")
    parser.add_argument("--arm64", action="store_true",
                        help="also cross-compile the Linux monitor and run it under qemu-aarch64")
    args = parser.parse_args()
    if args.output and (args.output.exists() or args.output.is_symlink()):
        parser.error("--output must be a new directory")
    with TemporaryDirectory(prefix="blasto monitor ") as directory:
        work = Path(directory)
        cli = args.blasto.resolve()
        check_targets(cli, work)
        monitor = build(cli, work / "kit")
        check_monitor(monitor)
        check_rule_failure(work)
        if args.arm64:
            print("Checking the Arm64 Linux monitor under QEMU.")
            arm = build_arm64(cli, work / "arm64")
            check_monitor("qemu-aarch64", arm)
            shutil.copy2(arm, monitor.parent / "monitor-arm64")
        if args.output:
            shutil.copytree(monitor.parent, args.output)
            print("Built", args.output / "monitor")


if __name__ == "__main__":
    main()
