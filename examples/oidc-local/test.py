"""Run the fixed fixtures locally, with no network or real sign-in."""

import io
import json
from pathlib import Path
import subprocess
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from unittest.mock import patch

from demo import Example, build, greet, visitor

compiler = Path(__file__).resolve().parents[2] / "target/release/blasto"


class Handoff(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.program = cls.enterClassContext(build(compiler))

    def setUp(self):
        for call in ("socket.getaddrinfo", "socket.socket.connect", "socket.socket.connect_ex"):
            self.enterContext(patch(call, side_effect=AssertionError("Unexpected network call")))

    def test_greeting_receives_only_the_given_name(self):
        for example, name in [(Example.MAYA, "Maya"), (Example.ZOE, "Zoë")]:
            with self.subTest(example=example), patch("demo.subprocess.run", wraps=subprocess.run) as run:
                output = io.StringIO()
                with redirect_stdout(output), redirect_stderr(output):
                    result = greet(self.program, example)
                self.assertFalse(output.getvalue())
                self.assertEqual(result, f"Welcome, {name}!")
                self.assertEqual(run.call_count, 1)
                args, options = run.call_args
                self.assertTrue(args == ([self.program],))
                self.assertTrue(json.loads(options["input"]) == {"givenName": name})
                self.assertFalse(options["env"])

    def test_unavailable_names_use_a_plain_greeting_without_calling_blasto(self):
        for example in Example:
            if example in (Example.MAYA, Example.ZOE):
                continue
            with self.subTest(example=example), patch("demo.subprocess.run") as run:
                output = io.StringIO()
                with redirect_stdout(output), redirect_stderr(output):
                    result = greet(self.program, example)
                self.assertEqual(result, "Hello!")
                self.assertFalse(run.called)
                self.assertFalse(output.getvalue())

    def test_the_adapter_accepts_only_built_in_cases(self):
        with self.assertRaises(ValueError):
            visitor({"givenName": "Maya"})

    def test_blasto_also_checks_the_input_shape(self):
        result = subprocess.run([self.program], input=b"{}", capture_output=True, env={}, timeout=5)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(result.stdout)


if __name__ == "__main__":
    compiler = Path(sys.argv.pop(1)).resolve()
    unittest.main(verbosity=2)
