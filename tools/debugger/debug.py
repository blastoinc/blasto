"""Find safe statement boundaries with the Blasto compiler and pause native code there."""

import argparse
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


# Blasto writes original and generated positions into its arithmetic error table.
# Compare everything except the coordinates, including the number of entries.
SITES = re.compile(
    r"^static BLASTO_OPERATOR_SITES: .*? = &\[\n"
    r"((?:    \(\d+, \d+, \d+, \d+\),\n)+)\];$", re.M
)
PROBE = re.compile(
    r"^( +)if false \{\n\1    let v_debugProbeLine = 0;\n\1\}\n", re.M
)


def without_positions(code):
    return SITES.sub(lambda match: "#" * match[1].count("\n"), code)


def map_lines(compiler, directory, source, code):
    # Try a harmless marker on each line separately. A probe can fail to parse
    # (e.g. inside a multiline call), disappear into a comment, or change which
    # statement belongs to an unbraced if. Never execute the probe translation.
    baseline = without_positions(code)
    path = directory / "probe.blasto"
    output = directory / "probe.rs"
    locations = {}
    offset = 0
    for number, line in enumerate(source.split("\n"), 1):
        start = offset
        offset += len(line) + 1
        if not line.lstrip()[:1].isalpha():
            continue
        path.write_text(source[:start] + "if (false) { const debugProbeLine = 0; } " +
                        source[start:], encoding="utf-8")
        probe = subprocess.run([compiler, "build", path, "--emit=rust", "--pkg-offline",
                                "-o", output], capture_output=True)
        if probe.returncode:
            continue
        lowered = output.read_text(encoding="utf-8")
        match = PROBE.search(lowered)
        if not match or without_positions(lowered[:match.start()] + lowered[match.end():]) != baseline:
            continue
        generated = lowered.count("\n", 0, match.start())
        locations[generated] = (number, len(match[1]))
    return locations


# The compiler emits helper headers on one line, including the optional
# allowance for generic names. Namespace prefixes carry their byte length.
HEADER = re.compile(r"^(?:#\[allow\(non_camel_case_types\)\] )?fn (main|f_\w+|ns_\d+_\w+)[(<]")


def frame_name(symbol):
    if symbol.startswith("ns_"):
        _, length, name = symbol.split("_", 2)
        prefix = name.encode()[:int(length)].decode()
        return prefix + "." + name[len(prefix) + 1:]
    return symbol.removeprefix("f_")


def instrument(code, locations, inspect):
    # Read bindings from the compiler's declarations, never from their uses.
    # Rust checks the scope and Debug implementation of every borrow.
    lines = code.split("\n")
    scopes = {}
    stops = {}
    for index, original in enumerate(lines):
        header = HEADER.match(original)
        if header:
            name = frame_name(header[1])
            # Keep the guard in scope through every return, including early exits.
            guard = f' let _blasto_frame = blasto_debug::enter("{name}");'
            lines[index] = original.replace("{", "{" + guard, 1)
        if header or original.startswith("fn "):
            scopes = {0: set(re.findall(r"\bv_(\w+):", original))}
        indent = len(original) - len(original.lstrip(" "))
        if original.strip().startswith("}"):
            scopes = {depth: names for depth, names in scopes.items() if depth <= indent}
        if index in locations:
            number, depth = locations[index]
            names = set()
            if inspect:
                for level, bindings in scopes.items():
                    if level <= depth:
                        names.update(bindings)
            stops[number] = sorted(names)
            refs = ", ".join(f'("{name}", &v_{name})' for name in stops[number])
            # Keep each generated line in place for the compiler's panic hook.
            lines[index] = f"blasto_debug::stop({number}, &[{refs}]); " + original
        local = re.match(r"^ +let (?:mut )?v_(\w+)\b", original)
        if local:
            scopes.setdefault(indent, set()).add(local[1])
        # Loop bindings and successful lookups start in the body. The header
        # still sees the outer variables and the fallback cannot see a hit.
        loop = re.match(r"^ +(?:\{ let mut |for (?:mut )?)v_(\w+)\b", original)
        lookup = re.match(r"^ +if let Some\((?:mut |ref mut )?v_(\w+)\) = ", original)
        binding = loop or lookup
        if binding:
            scopes.setdefault(indent + 4, set()).add(binding[1])
        pair = re.fullmatch(r" +for \(([^)]+)\) in blasto_pairs \{", original)
        if pair:
            # Both list.entries() and Map loops can use mut or skip a name with _.
            scopes.setdefault(indent + 4, set()).update(re.findall(r"\bv_(\w+)", pair[1]))
    # Validate conditions against the target line, even from a different call.
    entries = []
    for number, names in sorted(stops.items()):
        labels = ", ".join(f'"{name}"' for name in names)
        entries.append(f"({number}, &[{labels}])")
    table = "const STOPS: &[(usize, &[&str])] = &[" + ", ".join(entries) + "];"
    runtime = Path(__file__).with_name("pause.rs").read_text(encoding="utf-8")
    # The nested collection runtime already supplies the list display.
    list_display = any(line.startswith("impl<") and line.endswith("Debug for BlastoList<T> {")
                       for line in lines)
    if inspect and not list_display and "struct BlastoList<T: BlastoItem> {" in lines:
        # Render only the items, without changing the program's generated lines.
        runtime += """
impl<T: super::BlastoItem + Debug> Debug for super::BlastoList<T> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        self[..].fmt(f)
    }
}
"""
    return "\n".join(lines) + "\nmod blasto_debug { " + table + "\n" + runtime + "}\n"


def debug(args):
    source = args.file.read_text(encoding="utf-8")
    if args.file.suffix != ".blasto" or len(source) > 65536 or len(source.splitlines()) > 256:
        raise ValueError("choose a .blasto file with up to 256 lines and 65,536 characters")
    if re.search(r"\b(import|rust|stdin|async|Task|parallelMap|debugProbeLine)\b|@", source):
        raise ValueError("use a single synchronous CLI file without imports, Rust, stdin or attributes")
    compiler = os.environ.get("BLASTO", "blasto")
    with tempfile.TemporaryDirectory(prefix="blasto-debug-") as temp:
        directory = Path(temp)
        snapshot = directory / "snapshot.blasto"
        snapshot.write_text(source, encoding="utf-8")
        generated = directory / "input.rs"
        for options in [["check", snapshot], ["build", snapshot, "--emit=rust", "-o", generated]]:
            subprocess.run([compiler, *options, "--pkg-offline"], stdout=subprocess.DEVNULL, check=True)
        code = generated.read_text(encoding="utf-8")
        locations = map_lines(compiler, directory, source, code)
        if not locations:
            raise ValueError("no safe stop found. Put each statement on its own line inside braces")
        generated.write_text(instrument(code, locations, not args.no_values), encoding="utf-8")
        binary = directory / ("program.exe" if os.name == "nt" else "program")
        subprocess.run(["rustc", "input.rs", "--crate-name", "blasto_main", "--edition=2021",
                        "-C", "overflow-checks=yes", "-o", binary], cwd=directory, check=True)
        print(f"Debugging {args.file} (help for commands)", file=sys.stderr)
        return subprocess.run([binary, *args.arguments]).returncode


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-values", action="store_true", help="skip local value inspection")
    parser.add_argument("file", type=Path)
    parser.add_argument("arguments", nargs="*")
    args = parser.parse_args()
    for key in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "BLASTO_REMOTE_KEY",
                "BLASTO_ALERT_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"):
        os.environ.pop(key, None)
    os.environ["RUSTUP_AUTO_INSTALL"] = "0"
    os.environ["CARGO_NET_OFFLINE"] = "true"
    try:
        return debug(args)
    except subprocess.CalledProcessError as error:
        return error.returncode
    except (OSError, ValueError) as error:
        print(f"debug: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
