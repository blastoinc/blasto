"""Exercise the real native target and debugger command loop."""

import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
COMPILER = os.environ.get("BLASTO", "blasto")


def session(path, commands, *args, options=()):
    return subprocess.run(
        [sys.executable, "-I", HERE / "debug.py", *options, path, "--", *args],
        input=commands, capture_output=True, text=True, timeout=120,
    )


class Debugger(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.file = Path(scratch.name) / "daily tickets.blasto"

    def test_pause_step_and_resume(self):
        sample = HERE / "tickets.blasto"
        subprocess.run([COMPILER, "test", sample], check=True)
        normal = subprocess.check_output([COMPILER, "run", sample], text=True)
        self.assertEqual(normal, "10\n15\n")
        commands = ("break 6\nbreak 11\ncontinue\nprint guests\nprint total\n"
                    "step\nlocals\nstep\nprint price\nstep\nprint total\n"
                    "continue\nprint guests\nclear 11\ncontinue\n")
        result = session(sample, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, normal)
        self.assertEqual(result.stderr.count("11 | const total"), 2)
        self.assertIn("No stop on line 6", result.stderr)
        trace = result.stderr
        for expected in ["9 | let guests", "11 | const total", "guests = 2\n",
                         "No visible value named total", "2 | const price", "guests = 2\n",
                         "3 | return guests", "price = 5\n", "12 | console.log(total)",
                         "total = 10\n", "11 | const total", "guests = 3\n", "Cleared line 11"]:
            self.assertIn(expected, trace)
            trace = trace.split(expected, 1)[1]

    def test_tbreak_clears_before_the_first_prompt(self):
        commands = "break 11\ntbreak 11\nlist\ncontinue\nprint guests\nlist\ncontinue\n"
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertIn(" t 11 | const total", result.stderr)
        self.assertIn("debug> guests = 2\n", result.stderr)
        self.assertIn(">  11 | const total", result.stderr)
        self.assertEqual(result.stderr.count("debug>  11 | const total"), 1)

    def test_tbreak_waits_for_a_match_even_when_stepping(self):
        # Visit line 5 with four seats, then three, then two. The last two match.
        commands = ("tbreak 5 if guests >= seats\nstep\nstep\nstep\nprint seats\nlist\n"
                    "continue\nprint seats\nlist\ncontinue\n")
        result = session(HERE / "seats.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "4 seats fit\n3 seats fit\n2 seats fall short\n")
        self.assertIn("debug> seats = 4\n", result.stderr)
        self.assertIn(">t  5 | console.log", result.stderr)
        self.assertEqual(result.stderr.count("        if guests >= seats\n"), 1)
        self.assertIn("debug> seats = 3\n", result.stderr)
        self.assertIn(">   5 | console.log", result.stderr)
        self.assertEqual(result.stderr.count("debug>   5 | console.log"), 2)

    def test_tbreak_match_during_step_and_inside_finish(self):
        commands = ("tbreak 11\ntbreak 3 if guests === 2\ns\ns\nlist\ns\nfinish\n"
                    "print price\nlist\ncontinue\n")
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertIn(">  11 | const total", result.stderr)
        self.assertIn("debug> price = 5\n", result.stderr)
        self.assertIn(">   3 | return guests", result.stderr)
        self.assertEqual(result.stderr.count("debug>  11 | const total"), 1)

    def test_tbreak_keeps_quoted_spaces_and_rejects_a_bad_replacement(self):
        self.file.write_text("""function main(): void {
    const names = ["Mint tea", "Mint  tea", "Mint  tea"];
    for (const name of names) {
        console.log(name);
    }
}
""")
        commands = ('tbreak 4 if name === "Mint  tea"\nbreak 4 if name === "bad\n'
                    'tbreak 4 if missing === 2\ntbreak 4 if name == 2\n'
                    'continue\nprint name\ncontinue\n')
        result = session(self.file, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "Mint tea\nMint  tea\nMint  tea\n")
        self.assertIn("Use tbreak N if", result.stderr)
        self.assertIn('debug> name = "Mint  tea"\n', result.stderr)
        self.assertEqual(result.stderr.count("4 | console.log"), 1)

    def test_tbreak_clear_and_replace_without_values(self):
        commands = ("tbreak 2\nclear 2\ntbreak 11\nb 11\ntbreak 11 if guests === 3\n"
                    "tbreak 12\nc\nc\nc\nc\n")
        result = session(HERE / "tickets.blasto", commands, options=["--no-values"])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertIn("No visible value named guests on line 11", result.stderr)
        self.assertNotIn("2 | const price", result.stderr)
        self.assertEqual(result.stderr.count("11 | const total"), 2)
        self.assertEqual(result.stderr.count("12 | console.log"), 1)

    def test_skip_the_first_sale_and_stop_on_three_guests(self):
        commands = ("break 11\nbreak 11 if guests === 3\nlist\ncontinue\nprint guests\n"
                    "next\nprint total\nclear 11\nlist\ncontinue\n")
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        listed, cleared = result.stderr.split("Cleared line 11")
        self.assertIn(" * 11 | const total = cost(guests);\n        if guests === 3\n", listed)
        self.assertEqual(listed.count("debug>  11 | const total"), 1)
        self.assertIn("guests = 3\n", listed)
        self.assertIn("total = 15\n", listed)
        self.assertNotIn("if guests", cleared)
        self.assertNotIn("* 11", cleared)

    def test_compare_with_the_current_seat_count(self):
        commands = ("break 5 if guests > seats\nb 5 if guests > missing\n"
                    "b 5 if guests > seats + 1\nb 5 if guests == seats\n"
                    "list\ncontinue\nprint guests\nprint seats\ncontinue\n")
        result = session(HERE / "seats.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "4 seats fit\n3 seats fit\n2 seats fall short\n")
        self.assertIn(" *  5 | console.log(seats,", result.stderr)
        self.assertIn("        if guests > seats\n", result.stderr)
        self.assertEqual(result.stderr.count("Use break N if"), 3)
        self.assertEqual(result.stderr.count("debug>   5 | console.log"), 1)
        self.assertIn("debug> guests = 3\n", result.stderr)
        self.assertIn("debug> seats = 2\n", result.stderr)

    def test_compare_names_in_a_helper_without_matching_mixed_values(self):
        self.file.write_text("""function show(order: string, menu: string, ready: boolean, paid: boolean): void {
    console.log(order);
    console.log(ready);
    console.log(menu);
    console.log(paid);
}

function main(): void {
    show("Tea", "Tea", true, false);
    show("Cake", "Tea", true, true);
}
""")
        commands = ("b 2 if order === menu\nb 3 if ready !== paid\n"
                    "b 4 if menu !== paid\nb 5 if order < menu\n"
                    "c\np order\nc\np paid\nc\n")
        result = session(self.file, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "Tea\ntrue\nTea\nfalse\nCake\ntrue\nTea\ntrue\n")
        self.assertIn('debug> order = "Tea"\n', result.stderr)
        self.assertIn("debug> paid = false\n", result.stderr)
        self.assertEqual(result.stderr.count("| console.log"), 2)
        self.assertNotIn("Use break N if", result.stderr)

    def test_stop_above_the_ticket_limit(self):
        commands = "break 12 if total > 10\nlist\nc\np total\nclear 12\nc\n"
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertIn(" * 12 | console.log(total);\n        if total > 10\n", result.stderr)
        self.assertEqual(result.stderr.count("debug>  12 | console.log"), 1)
        self.assertIn("debug> total = 15\n", result.stderr)

    def test_stop_when_the_sale_differs_from_the_expected_total(self):
        commands = "break 12 if total !== 10\nlist\ncontinue\nprint total\ncontinue\n"
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertIn(" * 12 | console.log(total);\n        if total !== 10\n", result.stderr)
        self.assertEqual(result.stderr.count("debug>  12 | console.log"), 1)
        self.assertIn("debug> total = 15\n", result.stderr)

    def test_inequality_only_compares_like_values(self):
        self.file.write_text("""function main(): void {
    const label = "3";
    let n: i32 = -1;
    while (n <= 1) {
        const free = n < 0;
        console.log(label);
        console.log(n);
        console.log(free);
        n++;
    }
}
""")
        commands = ("b 5 if n !== 0\nb 6 if label !== 2\nb 7 if free !== 1\n"
                    "b 8 if n !== false\nb 9 if free !== true\nc\n" + "p n\nc\n" * 4)
        result = session(self.file, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "3\n-1\ntrue\n3\n0\nfalse\n3\n1\nfalse\n")
        self.assertNotIn("| console.log", result.stderr)
        self.assertEqual(result.stderr.count("5 | const free"), 2)
        self.assertEqual(result.stderr.count("9 | n++"), 2)
        stops = [line for line in result.stderr.splitlines() if line.startswith("debug> n =")]
        self.assertEqual(stops, [f"debug> n = {n}" for n in [-1, 0, 1, 1]])

    def test_order_integers_across_zero_and_different_digit_counts(self):
        self.file.write_text("""function main(): void {
    let n: i32 = -10;
    while (n <= 10) {
        console.log(n);
        n++;
    }
}
""")
        for condition, hits in [("< -9", [-10]), ("<= -9", [-10, -9]),
                                ("> 9", [10]), (">= 9", [9, 10]), (">= 0", list(range(11)))]:
            with self.subTest(condition=condition):
                commands = f"b 4 if n {condition}\nc\n" + "p n\nc\n" * len(hits)
                result = session(self.file, commands)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(result.stdout, "".join(f"{n}\n" for n in range(-10, 11)))
                stops = [line for line in result.stderr.splitlines() if line.startswith("debug> n =")]
                self.assertEqual(stops, [f"debug> n = {n}" for n in hits])

    def test_order_full_width_integers_but_skip_text_and_booleans(self):
        self.file.write_text("""function main(): void {
    const ticket: u64 = 18446744073709551615;
    const refund: i64 = -9223372036854775808;
    const label = "15";
    const paid = true;
    console.log(label);
    console.log(paid);
}
""")
        commands = ("b 3 if ticket > 18446744073709551614\n"
                    "b 4 if refund < -9223372036854775807\n"
                    "b 6 if label > 10\nb 7 if paid >= 0\nc\np ticket\nc\np refund\nc\n")
        result = session(self.file, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "15\ntrue\n")
        self.assertIn("debug> ticket = 18446744073709551615\n", result.stderr)
        self.assertIn("debug> refund = -9223372036854775808\n", result.stderr)
        self.assertNotIn("| console.log", result.stderr)

    def test_invalid_edits_preserve_the_condition_at_the_target_line(self):
        bad = ["== 2", "=== +2", "=== 02", "=== -0", "=== 2.0", "=== 1 + 1",
               "=== -9223372036854775809", "=== 18446744073709551616",
               "!= 2", "!== 02", "!== -0", "!== 1 + 1", "!== True", "!== 18446744073709551616",
               "> true", "<= false", ">= +2", "< 02", "> -0", "<= 2.0", "> 1 + 1",
               "< -9223372036854775809", ">= 18446744073709551616", "=> 2", "<"]
        commands = ("b 11 if guests === 3\nb 11 if total === 10\nclear 11 if guests === 3\n"
                    + "".join(f"b 11 if guests {expr}\n" for expr in bad)
                    + "c\np guests\nc\n")
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertIn("No visible value named total on line 11", result.stderr)
        self.assertIn("Use clear N.", result.stderr)
        self.assertEqual(result.stderr.count("Use break N if"), len(bad))
        self.assertIn("guests = 3\n", result.stderr)
        self.assertEqual(result.stderr.count("11 | const total"), 1)

    def test_condition_inside_next_and_finish(self):
        commands = ("b 11\nb 2 if guests === 3\nb 3 if guests === 3\nc\nn\np total\n"
                    "c\nn\nstack\nfinish\np price\nfinish\np total\nc\n")
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertEqual(result.stderr.count("2 | const price"), 1)
        self.assertIn("#0 cost at line 2\n#1 main at line 11", result.stderr)
        self.assertIn("total = 10\n", result.stderr)
        self.assertIn("price = 5\n", result.stderr)
        self.assertIn("total = 15\n", result.stderr)

    def test_compare_large_integers_and_keep_text_distinct(self):
        self.file.write_text("""function main(): void {
    const ticket: u64 = 18446744073709551615;
    const refund: i64 = -9223372036854775808;
    const label = "3";
    console.log(label);
}
""")
        for op, ticket, refund in [("===", 2**64 - 1, -(2**63)), ("!==", 2**64 - 2, 1 - 2**63)]:
            with self.subTest(operator=op):
                commands = (f"b 3 if ticket {op} {ticket}\nb 4 if refund {op} {refund}\n"
                            f"b 5 if label {op} 3\nc\np ticket\nc\np refund\nc\n")
                result = session(self.file, commands)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(result.stdout, "3\n")
                self.assertIn("debug> ticket = 18446744073709551615\n", result.stderr)
                self.assertIn("debug> refund = -9223372036854775808\n", result.stderr)
                self.assertNotIn("5 | console.log", result.stderr)

    def test_signed_boolean_and_repeated_conditions(self):
        self.file.write_text("""function main(): void {
    let n: i32 = -2;
    while (n < 2) {
        const free = n < 0;
        console.log(free);
        n++;
    }
}
""")
        result = session(self.file, "b 4 if n === -1\nb 5 if free === false\nc\np n\nc\np n\nc\np n\nc\n")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "true\ntrue\nfalse\nfalse\n")
        self.assertEqual(result.stderr.count("4 | const free"), 1)
        self.assertEqual(result.stderr.count("5 | console.log"), 2)
        for n in [-1, 0, 1]:
            self.assertIn(f"debug> n = {n}\n", result.stderr)

    def test_no_values_keeps_plain_breakpoints(self):
        result = session(HERE / "tickets.blasto", "b 11\nb 11 if guests === 3\nb 11 if guests !== 2\nc\nc\nc\n",
                         options=["--no-values"])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertEqual(result.stderr.count("No visible value named guests on line 11"), 2)
        self.assertEqual(result.stderr.count("11 | const total"), 2)

    def test_next_and_finish_respect_breakpoints(self):
        # First call runs in full. The second hits an explicit breakpoint even
        # though we asked to step over the call. Finish stops in the caller.
        commands = ("b 11\nc\nnext\np total\nc\nb 2\nn\nstack\n"
                    "b 3\nf\np price\nfinish\nstack\np total\nf\n")
        result = session(HERE / "tickets.blasto", commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "10\n15\n")
        self.assertEqual(result.stderr.count("2 | const price"), 1)
        self.assertEqual(result.stderr.count("12 | console.log"), 2)
        self.assertIn("total = 10\n", result.stderr)
        self.assertIn("#0 cost at line 2\n#1 main at line 11\n", result.stderr)
        self.assertIn("price = 5\n", result.stderr)
        self.assertIn("#0 main at line 12\ndebug> total = 15\n", result.stderr)

    def test_return_skips_sibling_call_and_recursive_frames(self):
        self.file.write_text("""function sum(n: u32): u32 {
    if (n === 0) {
        return 0;
    }
    return n + sum(n - 1);
}
function main(count: u32): void {
    const total = sum(count) + sum(1);
    console.log(total);
}
""")
        for command in ("next", "finish"):
            with self.subTest(command=command):
                commands = "b 3\nc\nstack\nclear 3\n" + command + "\nstack\np total\nc\n"
                result = session(self.file, commands, "2")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(result.stdout, "4\n")
                self.assertIn("#0 sum at line 3\n#1 sum at line 5\n"
                              "#2 sum at line 5\n#3 main at line 8\n", result.stderr)
                self.assertIn("#0 main at line 9\ndebug> total = 4\n", result.stderr)

    def test_stack_in_generic_and_dotted_helpers_without_values(self):
        sample = HERE.parents[1] / "examples" / "shipping.blasto"
        result = session(sample, "b 14\nc\nstack\nfinish\nstack\nc\n", options=["--no-values"])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "500\n800\n")
        self.assertIn("#0 Pickup.quote at line 14\n#1 total at line 23\n"
                      "#2 main at line 32\n", result.stderr)
        self.assertIn("#0 main at line 33\n", result.stderr)

    def test_quit_before_output(self):
        result = session(HERE / "tickets.blasto", "b 12\nc\nlist\np total\nquit\n",
                         options=["--no-values"])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(">* 12 | console.log(total)", result.stderr)
        self.assertIn("No visible value named total", result.stderr)
        self.assertEqual(result.stdout, "")

    def test_arguments_and_loop_scope(self):
        self.file.write_text("""function main(who: string, count: u32): void {
    for (let i: u32 = 0; i < count; i++) {
        if (i === 1) {
            const message = "second";
            console.log(message);
        }
        console.log(who);
    }
    console.log(count);
}
""")
        result = session(self.file, "p who\nb 5\nb 9\nc\nlocals\nc\np i\np message\nc\n",
                         "Eva", "2")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "Eva\nsecond\nEva\n2\n")
        self.assertIn('who = "Eva"', result.stderr)
        self.assertIn('message = "second"', result.stderr)
        self.assertIn("i = 1", result.stderr)
        self.assertIn("No visible value named i", result.stderr)
        self.assertIn("No visible value named message", result.stderr)

    def test_stop_for_a_named_order(self):
        sample = HERE.parents[1] / "examples" / "tea-orders.blasto"
        for condition in ['=== "Tea"', '!== "Cake"']:
            commands = f'b 6 if name {condition}\nlist\nc\nprint name\nprint count\nc\n'
            result = session(sample, commands)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, "Cake 1\nTea 2\n")
            self.assertIn(f'        if name {condition}\n', result.stderr)
            self.assertEqual(result.stderr.count("6 | console.log"), 2)  # list and one stop
            self.assertIn('debug> name = "Tea"\ndebug> count = 2\n', result.stderr)

    def test_quoted_text_keeps_spaces_and_escapes(self):
        self.file.write_text("""function main(name: string): void {
    const cost = 3;
    console.log(name);
}
""")
        for value, printed in [('Café  tea', '"Café  tea"'), ('', '""'),
                               ('A\x01B\t', r'"A\u{1}B\t"'),
                               ('Tea "A"\\B\n', r'"Tea \"A\"\\B\n"')]:
            commands = f'b 3 if name === {printed}\nc\nprint name\nc\n'
            result = session(self.file, commands, value)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, value + "\n")
            self.assertIn(f'debug> name = {printed}\n', result.stderr)
        result = session(self.file, 'b 3 if name === "Café tea"\nc\n', "Café  tea")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "Café  tea\n")
        self.assertNotIn("3 | console.log", result.stderr)

    def test_invalid_text_conditions_keep_the_previous_breakpoint(self):
        sample = HERE.parents[1] / "examples" / "tea-orders.blasto"
        bad = ['=== Tea', "=== 'Tea'", '=== "Tea', '=== "Tea" "Cake"', r'!== "\q"',
               r'=== "\u{110000}"', r'=== "\u{d800}"', r'=== "\u{54}ea"', r'=== "\u{"',
               '!== "Tea" + "Cake"', '>= "Tea"', '=== "Tea" trailing']
        commands = ('b 6 if name === "Tea"\n'
                    + ''.join(f'b 6 if name {expr}\n' for expr in bad)
                    + 'c\nprint name\nc\n')
        result = session(sample, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stderr.count("Use break N if"), len(bad))
        self.assertIn('debug> name = "Tea"\n', result.stderr)
        self.assertEqual(result.stderr.count("6 | console.log"), 1)

    def test_quoted_literals_never_match_an_integer_or_boolean(self):
        self.file.write_text("""function main(): void {
    const n = 7;
    const paid = true;
    console.log(n);
    console.log(paid);
}
""")
        for op in ["===", "!=="]:
            commands = f'b 4 if n {op} "7"\nb 5 if paid {op} "true"\nc\n'
            result = session(self.file, commands)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, "7\ntrue\n")
            self.assertEqual(result.stderr.count("Breakpoint on line"), 2)
            self.assertNotIn("| console.log", result.stderr)

    def test_stop_on_the_order_for_two_teas(self):
        sample = HERE.parents[1] / "examples" / "tea-orders.blasto"
        result = session(sample, "b 6 if count === 2\nc\np name\np count\nc\n")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "Cake 1\nTea 2\n")
        self.assertEqual(result.stderr.count("6 | console.log"), 1)
        self.assertIn('debug> name = "Tea"\ndebug> count = 2\n', result.stderr)
        plain = session(sample, 'b 6 if count === 2\nb 6\nb 6 if name === "Tea"\nc\np name\nc\nc\n',
                        options=["--no-values"])
        self.assertEqual(plain.returncode, 0, plain.stderr)
        self.assertEqual(plain.stdout, result.stdout)
        self.assertIn("No visible value named name on line 6", plain.stderr)
        self.assertEqual(plain.stderr.count("6 | console.log"), 2)
        self.assertIn("No visible value named count on line 6", plain.stderr)
        self.assertIn("No visible value named name", plain.stderr)

    def test_inspect_a_list_and_its_current_entry(self):
        sample = HERE.parents[1] / "examples" / "numbered-items.blasto"
        result = session(sample, "b 4 if index === 1\nc\nlocals\nc\n")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "1. Mia\n2. Jo\n3. Lee\n")
        self.assertEqual(result.stderr.count("4 | console.log"), 1)
        self.assertIn('index = 1\nname = "Jo"\nnames = ["Mia", "Jo", "Lee"]\n', result.stderr)

    def test_skip_lists_even_when_their_displays_are_equal(self):
        sample = HERE.parents[1] / "examples" / "numbered-items.blasto"
        result = session(sample, "b 4 if names === names\nc\n")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "1. Mia\n2. Jo\n3. Lee\n")
        self.assertIn("Breakpoint on line 4 if names === names", result.stderr)
        self.assertNotIn("4 | console.log", result.stderr)

    def test_nested_lists_keep_the_compilers_display(self):
        self.file.write_text("""function main(): void {
    const rows: u32[][] = [[1], [2]];
    console.log(rows.length);
}
""")
        result = session(self.file, "step\np rows\nc\n")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "2\n")
        self.assertIn("debug> rows = [[1], [2]]\n", result.stderr)

    def test_inspect_a_borrowed_list_only_after_a_successful_split(self):
        self.file.write_text("""function main(): void {
    const saved = "Tea,Cake";
    if (const parts: string[] = saved.split(",")) {
        console.log(parts.length);
    } else {
        console.log(0);
    }
    console.log(saved);
}
""")
        commands = "b 4\nb 6 if parts === 2\nb 8\nc\np parts\nc\np parts\nc\n"
        result = session(self.file, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "2\nTea,Cake\n")
        self.assertIn("No visible value named parts on line 6", result.stderr)
        self.assertIn('4 | console.log(parts.length);\ndebug> parts = ["Tea", "Cake"]\n', result.stderr)
        self.assertIn("8 | console.log(saved);\ndebug> No visible value named parts\n", result.stderr)

    def test_mutable_pairs_skipped_names_and_nested_lookup(self):
        self.file.write_text("""function main(): void {
    const orders = new Map<string, u32>();
    orders.set("Tea", 2);
    const count: u32 = 7;
    for (let [_, count] of orders) {
        count++;
        console.log(count);
    }
    for (const [name, _] of orders.entries()) {
        if (let amount = orders.get(name)) {
            amount++;
            console.log(amount);
        } else {
            console.log(0);
        }
    }
    console.log(count);
}
""")
        commands = ("b 5 if count === 7\nb 7 if count === 3\nb 12 if amount === 3\n"
                    "b 14 if amount === 3\nb 17 if count === 7\nc\np count\nc\np count\np _\n"
                    "c\np amount\np name\nc\np count\np name\np amount\nc\n")
        result = session(self.file, commands)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "3\n3\n7\n")
        self.assertIn("No visible value named amount on line 14", result.stderr)
        self.assertIn("5 | for (let [_, count] of orders) {\ndebug> count = 7\n", result.stderr)
        self.assertIn("debug> count = 3\ndebug> No visible value named _\n", result.stderr)
        self.assertIn('debug> amount = 3\ndebug> name = "Tea"\n', result.stderr)
        self.assertIn("17 | console.log(count);\ndebug> count = 7\ndebug> No visible value named name\n"
                      "debug> No visible value named amount\n", result.stderr)

    def test_skip_unsafe_unbraced_insertion_and_keep_overflow_location(self):
        source = """function main(): void {
    if (false)
        console.log("unreachable");
    let n: u8 = 255;
    n++;
    console.log(n);
}
"""
        self.file.write_text(source)
        normal = subprocess.run([COMPILER, "run", self.file], capture_output=True, text=True)
        self.assertNotEqual(normal.returncode, 0)
        result = session(self.file, "b 3\nb 5\nc\np n\nc\n")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("No stop on line 3", result.stderr)
        self.assertIn("n = 255", result.stderr)
        self.assertIn("overflow in main at line 5", normal.stderr)
        self.assertIn(normal.stderr.strip(), result.stderr)
        self.assertEqual(result.stdout, "")
        self.assertEqual(self.file.read_text(), source)

    def test_reject_unsupported_and_invalid_programs(self):
        for source in ['import { cost } from "./price.blasto";', 'rust { fn extra() {} }',
                       'function main(@stdin request: string): void {}',
                       'function main(): void { console.log(1); }',
                       'function main(): void {\n    const n: u8 = "bad";\n}']:
            with self.subTest(source=source):
                self.file.write_text(source)
                result = session(self.file, "c\n")
                self.assertNotEqual(result.returncode, 0)
                self.assertNotIn("debug>", result.stderr)
                self.assertEqual(result.stdout, "")


if __name__ == "__main__":
    unittest.main()
