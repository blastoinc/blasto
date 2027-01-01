"""Python binding for the Blasto price example. No GUI packages are needed."""
import ctypes
from pathlib import Path
import stat
import sys


ABI = 1
MAX_CENTS = 2**32 - 1


class Result(ctypes.Structure):
    _fields_ = [("status", ctypes.c_int64), ("value", ctypes.c_int64)]


def library_name():
    """Match the host library produced by a native build without --target."""
    names = {"linux": "libblasto.so", "darwin": "libblasto.dylib", "win32": "blasto.dll"}
    if sys.platform not in names:
        raise RuntimeError("Build the example on Linux, macOS or Windows.")
    return names[sys.platform]


def regular(path, expected):
    try:
        info = path.lstat()
    except OSError:
        return False
    # On Windows a directory junction is a reparse point, not a symlink.
    reparse = getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    return expected(info.st_mode) and not reparse


def load_price(kit):
    """Bind the versioned symbol in a trusted host kit."""
    kit = Path(kit).absolute()
    library = kit / library_name()
    if not regular(kit, stat.S_ISDIR) or not regular(library, stat.S_ISREG):
        raise RuntimeError("Expected a regular price library in a trusted folder.")
    try:
        price = ctypes.CDLL(str(library)).blasto_v1_u32_u8_to_u32_price
    except (OSError, AttributeError) as error:
        raise RuntimeError("Cannot load the Blasto price library.") from error
    price.argtypes = [ctypes.c_uint32, ctypes.c_int64, ctypes.c_int64]
    price.restype = Result
    return price


def checked_cents(price, original, discount):
    # Python integers are unbounded. Validate before ctypes can truncate them.
    if type(original) is not int or type(discount) is not int:
        raise TypeError("Use integer cents and an integer percentage.")
    if not 0 <= original <= MAX_CENTS or not 0 <= discount <= 100:
        raise ValueError("Expected cents in 0..4294967295 and discount in 0..100.")
    reply = price(ABI, original, discount)
    if reply.status == 1:
        raise RuntimeError("Incompatible price ABI.")
    if reply.status == 2:
        raise ValueError("The price library rejected these inputs.")
    if reply.status == 3:
        raise ArithmeticError("Price calculation failed.")
    if reply.status != 0 or not 0 <= reply.value <= original:
        raise RuntimeError("Unexpected price reply.")
    return reply.value


class Price:
    """Load a trusted kit once, then call cents(original, discount)."""

    def __init__(self, kit):
        self._call = load_price(kit)

    def cents(self, original: int, discount: int) -> int:
        return checked_cents(self._call, original, discount)
