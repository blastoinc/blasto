"""An in-memory OIDC claim handoff using only the built-in examples."""

import argparse
from contextlib import contextmanager
from enum import Enum, auto
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
import jwt


class Example(Enum):
    MAYA = auto()
    ZOE = auto()
    DIFFERENT_REQUEST = auto()
    NO_ID_TOKEN = auto()
    DIFFERENT_ISSUER = auto()
    OTHER_SAMPLE_KEY = auto()
    DIFFERENT_CLIENT = auto()
    DIFFERENT_NONCE = auto()
    EXPIRED = auto()
    NO_SUBJECT = auto()
    NO_NAME = auto()
    INVALID_NAME = auto()


ISSUER = "https://issuer.invalid"
CLIENT = "local-greeting"
# Repeatable fixture labels only. No browser, account or provider exists.
STATE = "sample-request"
NONCE = "sample-visit"


def _reply(example, signer):
    """Construct one synthetic reply in memory."""
    now = int(time.time())
    claims = {
        "iss": "https://other.invalid" if example == Example.DIFFERENT_ISSUER else ISSUER,
        "aud": "other-sample" if example == Example.DIFFERENT_CLIENT else CLIENT,
        "sub": "sample-2" if example == Example.ZOE else "sample-1",
        "iat": now - 120,
        "exp": now - 60 if example == Example.EXPIRED else now + 300,
        "nonce": "another-visit" if example == Example.DIFFERENT_NONCE else NONCE,
        "given_name": "Zoë" if example == Example.ZOE else "Maya",
        "locale": "en",
    }
    if example == Example.NO_SUBJECT:
        del claims["sub"]
    if example == Example.NO_NAME:
        del claims["given_name"]
    if example == Example.INVALID_NAME:
        claims["given_name"] = "Two\nlines"
    if example == Example.OTHER_SAMPLE_KEY:
        signer = Ed25519PrivateKey.generate()
    reply = {"state": "other-request" if example == Example.DIFFERENT_REQUEST else STATE}
    if example != Example.NO_ID_TOKEN:
        reply["id_token"] = jwt.encode(claims, signer, algorithm="EdDSA")
    return reply


def visitor(example):
    """Return only the greeting input, or None when personalization is unavailable."""
    if not isinstance(example, Example):
        raise ValueError("Choose a built-in example.")
    # The fixture supplies the expected public key separately from the reply.
    signer = Ed25519PrivateKey.generate()
    public_key = signer.public_key()
    reply = _reply(example, signer)
    if reply["state"] != STATE or "id_token" not in reply:
        return None
    try:
        claims = jwt.decode(
            reply["id_token"], public_key,
            algorithms=["EdDSA"], issuer=ISSUER, audience=CLIENT,
            options={"require": ["iss", "sub", "aud", "iat", "exp", "nonce"], "strict_aud": True},
        )
    except jwt.InvalidTokenError:
        return None
    if claims["nonce"] != NONCE or not claims["sub"]:
        return None
    name = claims.get("given_name")
    if not isinstance(name, str) or not name.isprintable() or not 1 <= len(name.strip()) <= 40:
        return None
    return {"givenName": name.strip()}


@contextmanager
def build(compiler):
    with tempfile.TemporaryDirectory(prefix="blasto-greeting-") as folder:
        program = Path(folder) / ("welcome.exe" if os.name == "nt" else "welcome")
        source = Path(__file__).with_name("welcome.blasto")
        subprocess.run([compiler, "build", source, "-o", program], check=True, capture_output=True)
        yield program


def greet(program, example):
    data = visitor(example)
    if data is None:
        return "Hello!"
    greeting = subprocess.run(
        [program], input=json.dumps(data), text=True, encoding="utf-8",
        capture_output=True, env={}, check=True, timeout=5,
    )
    return greeting.stdout.rstrip("\r\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("compiler", type=Path)
    args = parser.parse_args()
    with build(args.compiler.resolve()) as program:
        print(greet(program, Example.MAYA))
        print(greet(program, Example.EXPIRED))
