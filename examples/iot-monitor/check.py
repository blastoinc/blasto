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


def check_failures(work):
    # Simulate a library error, an unexpected result and a driver reporting the wrong speed.
    faulty = b"""
    #include "blasto.h"
    #include <termios.h>
    speed_t wrong_speed(const struct termios *settings) { return B4800; }
    BlastoResult blasto_v1_i16_to_u8_warning(uint32_t version, int64_t degrees) {
        if (degrees == 29) return (BlastoResult){BLASTO_CALCULATION_ERROR, 0};
        return (BlastoResult){BLASTO_OK, 3};
    }
    """
    program = work / "faulty"
    run("cc", "-std=c11", "-Dcfgetispeed=wrong_speed", "-I", work / "kit",
        HERE / "monitor.c", "-x", "c", "-", "-o", program,
        data=faulty)
    for data in (b"T=29\n", b"T=30\n"):
        assert not run(program, data=data, status=1)

    master, slave = pty.openpty()
    try:
        before = termios.tcgetattr(slave)
        result = subprocess.run([program, "--device", os.ttyname(slave), "--baud", "115200"],
                                capture_output=True, timeout=5)
        assert result.returncode == 1 and not result.stdout
        assert result.stderr == b"Serial speed did not match.\n"
        assert termios.tcgetattr(slave) == before
    finally:
        os.close(master)
        os.close(slave)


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


def check_interval(command, option):
    for value in ("", "0", "-1", "+1", " 1", "01", "1.5", "60001", "9" * 100):
        assert not run(*command, option, value, status=2)
    assert not run(*command, option, status=2)
    for other in ("--idle-ms", "--stale-ms"):
        assert not run(*command, option, "1", other, "2", status=2)
    for value in ("1", "60000"):
        # Provide immediate EOF even if the parent gets descheduled at startup.
        result = subprocess.run([*command, option, value], stdin=subprocess.DEVNULL,
                                capture_output=True, timeout=5, check=True)
        assert not result.stdout


def check_idle(command):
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


def check_stale(command):
    # Keep poll readable for the entire gap. Waiting for a poll timeout
    # alone would let a noisy source hide a missing reading indefinitely.
    with TemporaryDirectory() as directory:
        path = Path(directory) / "noise"
        with path.open("wb") as stream:
            for _ in range(16):
                stream.write(b"x" * 1048576)
            stream.write(b"T=30\nT=29\n")
        with path.open("rb") as stream:
            result = subprocess.run([*command, "--stale-ms", "1"], stdin=stream,
                                    capture_output=True, timeout=30, check=True)
        assert list(map(json.loads, result.stdout.splitlines())) == [
            {"error": "stale"}, {"error": "too_long"}, {"celsius": 29, "warning": False}]

    with subprocess.Popen([*command, "--stale-ms", "150"], bufsize=0, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE) as child:
        try:
            def expect(error):
                assert json.loads(read_line(child.stdout)) == {"error": error}

            expect("stale")
            child.stdin.write(b"noise\nT=126\nabcdefgh\nT=3")
            for error in ("syntax", "range", "too_long"):
                expect(error)
            assert not select.select([child.stdout], [], [], 0.35)[0]
            started = time.monotonic()
            child.stdin.write(b"0\nnoise\nT=2")
            assert json.loads(read_line(child.stdout)) == {"celsius": 30, "warning": True}
            expect("syntax")
            expect("stale")
            assert time.monotonic() - started >= 0.14
            child.stdin.write(b"9\n")
            assert json.loads(read_line(child.stdout)) == {"celsius": 29, "warning": False}
            expect("stale")
            child.stdin.close()
            assert child.wait(timeout=5) == 0
            assert not child.stdout.read() and not child.stderr.read()
        finally:
            if child.poll() is None:
                child.kill()
    print("Stale checks passed continuous noise, invalid readings, partial lines and recovery.")


def check_baud_errors(command):
    # The source file would cause a serial setup error if opened.
    device = ["--device", SOURCE]
    for value in ("", "0", "4800", "9601", "09600", "+9600", " 9600", "9600 ", "115200x", "9" * 100):
        assert not run(*command, *device, "--baud", value, status=2)
    assert not run(*command, *device, "--baud", status=2)
    assert not run(*command, *device, "--baud", "9600", "--baud", "19200", status=2)
    assert not run(*command, "--baud", "115200", status=2)


def check_serial(command, disconnect=False, mode=None, baud=None):
    master, slave = pty.openpty()
    before = termios.tcgetattr(slave)
    try:
        device = ["--device", os.ttyname(slave)]
        speed = ["--baud", str(baud)] if baud else []
        args = [*command, *speed, *device] if mode else [*command, *device, *speed]
        if mode:
            args += [f"--{mode}-ms", "650"]  # Longer than one shutdown poll.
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
                expected_speed = getattr(termios, f"B{baud or 9600}")
                assert attrs[4:6] == [expected_speed, expected_speed]
                assert attrs[2] & termios.CSIZE == termios.CS8
                assert not attrs[2] & (termios.PARENB | termios.CSTOPB | termios.CRTSCTS)
                assert not attrs[3] & (termios.ICANON | termios.ECHO)
                assert not attrs[0] & (termios.IXON | termios.IXOFF)
                if mode == "idle":
                    assert json.loads(read_line(child.stdout)) == {"error": "idle"}
                started = time.monotonic()
                os.write(master, b"T=2")
                if mode:
                    assert json.loads(read_line(child.stdout)) == {"error": mode}
                if mode == "idle":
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
    print(f"Pseudo-terminal passed {baud or 9600} 8N1, split and combined frames, recovery and settings restore.",
          f"{mode.title()} reporting enabled." if mode else "Default mode.")


def check_monitor(*command):
    check_stream(command)
    for option in ("--idle-ms", "--stale-ms"):
        check_interval(command, option)
    check_idle(command)
    check_stale(command)
    check_baud_errors(command)
    check_serial(command)
    check_serial(command, mode="idle")
    check_serial(command, mode="stale")
    for baud in (9600, 19200, 38400):
        check_serial(command, baud=baud)
    check_serial(command, mode="idle", baud=57600)
    check_serial(command, mode="stale", baud=115200)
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
        check_failures(work)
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
