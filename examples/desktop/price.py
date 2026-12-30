"""A small Linux desktop host for the generated Blasto price library."""
import argparse
import ctypes
from pathlib import Path
import re
import sys

try:
    import tkinter as tk
    from tkinter import font, messagebox
except ImportError:
    sys.exit("This app needs Python 3 with Tkinter. Check that python3 -m tkinter works.")


ABI = 1
MAX_CENTS = 2**32 - 1
REBUILD = "The price library is missing or incompatible. Rebuild the app folder."


class Result(ctypes.Structure):
    _fields_ = [("status", ctypes.c_int64), ("value", ctypes.c_int64)]


def load_price():
    # Always use this package's kit, even when launched from another directory.
    kit = Path(__file__).resolve().parent / "native"
    library = kit / "libblasto.so"
    if kit.is_symlink() or library.is_symlink() or not library.is_file():
        raise RuntimeError(REBUILD)
    try:
        price = ctypes.CDLL(str(library)).blasto_v1_u32_u8_to_u32_price
    except (OSError, AttributeError):
        raise RuntimeError(REBUILD) from None
    price.argtypes = [ctypes.c_uint32, ctypes.c_int64, ctypes.c_int64]
    price.restype = Result
    return price


class InvalidInput(ValueError):
    def __init__(self, column, message):
        super().__init__(message)
        self.column = column


def quote(price, amount, discount):
    # Parse text before ctypes can narrow a large Python integer. No floats.
    amount, discount = amount.strip(), discount.strip()
    if not re.fullmatch(r"[0-9]{1,8}(?:\.[0-9]{1,2})?", amount):
        raise InvalidInput(0, "Use up to two decimal places, like 5.00.")
    dollars, _, fraction = amount.partition(".")
    cents = int(dollars) * 100 + int(fraction.ljust(2, "0"))
    if cents > MAX_CENTS:
        raise InvalidInput(0, "Enter a price up to $42,949,672.95.")
    if not re.fullmatch(r"[0-9]{1,3}", discount) or int(discount) > 100:
        raise InvalidInput(1, "Enter a whole discount from 0 to 100.")
    percent = int(discount)
    result = price(ABI, cents, percent)
    if result.status == 1:
        raise RuntimeError(REBUILD)
    if result.status == 2:
        raise RuntimeError("The library rejected these numbers. Check both fields.")
    if result.status != 0 or not 0 <= result.value <= cents:
        raise RuntimeError("Could not calculate the price. Reset and try again.")
    return result.value, cents - result.value


def money(cents):
    return f"${cents // 100:,}.{cents % 100:02d}"


PAPER, INK, MUTED = "#f6f5ef", "#142f2b", "#435e57"
GREEN, DARK, MINT = "#006554", "#103e36", "#b9efd4"
RED, BORDER = "#a12921", "#91a69f"


class Calculator:
    def __init__(self, root, price):
        self.price = price
        self.family = font.nametofont("TkDefaultFont", root=root).actual("family")
        self.invalid = None
        root.title("Sale price")
        root.configure(bg=PAPER)
        panel = tk.Frame(root, bg=PAPER, padx=28, pady=26)
        panel.pack(fill="both", expand=True)
        panel.columnconfigure((0, 1), weight=1, uniform="inputs")

        heading = tk.Frame(panel, bg=PAPER)
        heading.grid(row=0, columnspan=2, sticky="w")
        tag = tk.Canvas(heading, bg=PAPER, width=36, height=34, highlightthickness=0)
        tag.create_polygon(2, 2, 18, 2, 34, 18, 20, 32, 2, 14, fill=GREEN, outline="")
        tag.create_oval(7, 6, 12, 11, fill=PAPER, outline="")
        tag.create_line(14, 20, 22, 12, fill=MINT, width=2)
        tag.create_line(18, 24, 26, 16, fill=MINT, width=2)
        tag.pack(side="left", padx=(0, 9))
        self.label(heading, "Sale price", 22, bold=True).pack(side="left")
        self.label(panel, "Find the discounted price in US dollars.", 11, MUTED).grid(
            row=1, columnspan=2, sticky="w", pady=(3, 22))
        self.amount = tk.StringVar(value="5.00")
        self.discount = tk.StringVar(value="20")
        self.inputs = []
        for column, (title, value) in enumerate([
                ("Original price ($)", self.amount), ("Discount (%)", self.discount)]):
            gap = (0, 8) if column == 0 else (8, 0)
            self.label(panel, title, 11, bold=True).grid(row=2, column=column, sticky="w", padx=gap)
            box = tk.Frame(panel, bg="white", padx=8, pady=8, highlightthickness=2)
            box.grid(row=3, column=column, sticky="ew", padx=gap, pady=(6, 0))
            entry = tk.Entry(box, textvariable=value, width=14, font=(self.family, 14),
                             bg="white", fg=INK, highlightthickness=0, borderwidth=0,
                             insertbackground=INK, selectbackground=GREEN, selectforeground="white")
            entry.pack(fill="x")
            box.bind("<Button-1>", lambda event, field=entry: field.focus_set())
            entry.bind("<FocusIn>", self.borders)
            entry.bind("<FocusOut>", self.borders)
            entry.bind("<Control-a>", self.select_all)
            self.inputs.append(entry)
            value.trace_add("write", self.edited)

        self.status = self.label(panel, "", 10, MUTED)
        self.status.grid(row=4, columnspan=2, sticky="w", pady=(7, 13))
        root.update_idletasks()
        self.status.configure(justify="left", wraplength=panel.winfo_reqwidth() - 56)
        self.calculate = self.button(panel, "Calculate", GREEN, "white", self.submit)
        self.calculate.grid(row=5, column=0, sticky="ew", padx=(0, 8))
        self.restore = self.button(panel, "Reset", "#dce8df", INK, self.reset)
        self.restore.grid(row=5, column=1, sticky="ew", padx=(8, 0))

        card = tk.Frame(panel, bg=DARK, padx=20, pady=17)
        card.grid(row=6, columnspan=2, sticky="ew", pady=(22, 13))
        self.label(card, "Price after discount", 11, MINT, True).pack(anchor="w")
        self.total = self.label(card, "", 26, "white", True)
        self.total.pack(anchor="w")
        self.saved = self.label(card, "", 11, MINT)
        self.saved.pack(anchor="w")
        self.label(panel, "Enter to calculate    ·    Esc to reset", 10, MUTED).grid(
            row=7, columnspan=2, sticky="w")

        root.bind("<Return>", self.enter)
        root.bind("<KP_Enter>", self.enter)
        root.bind("<Escape>", self.reset)
        self.reset()
        root.update_idletasks()
        root.minsize(root.winfo_reqwidth(), root.winfo_reqheight())
        root.resizable(True, False)

    def label(self, parent, text, size, color=INK, bold=False):
        return tk.Label(parent, text=text, bg=parent["bg"], fg=color, padx=0, pady=0,
                        font=(self.family, size, "bold" if bold else "normal"))

    def button(self, parent, title, background, color, command):
        return tk.Button(parent, text=title, command=command, bg=background, fg=color,
                         font=(self.family, 11, "bold"), pady=9, relief="flat", cursor="hand2",
                         highlightbackground=PAPER, highlightcolor="#b45114", highlightthickness=2,
                         activebackground=DARK, activeforeground="white")

    @staticmethod
    def select_all(event):
        event.widget.selection_range(0, "end")
        return "break"

    def enter(self, event):
        if event.widget == self.restore:
            self.reset()
        else:
            self.submit()
        return "break"

    def edited(self, *_):
        self.total.configure(text="-")
        self.saved.configure(text="Calculate to see your savings.")
        self.status.configure(text="Use a whole discount from 0 to 100.", fg=MUTED)
        self.invalid = None
        self.borders()

    def borders(self, event=None):
        for field in self.inputs:
            color = GREEN if field.focus_get() == field else BORDER
            if field == self.invalid:
                color = RED
            field.master.configure(highlightbackground=color, highlightcolor=color)

    def submit(self):
        self.edited()
        try:
            due, saving = quote(self.price, self.amount.get(), self.discount.get())
        except InvalidInput as error:
            self.status.configure(text=str(error), fg=RED)
            self.invalid = self.inputs[error.column]
            self.invalid.focus_set()
            self.invalid.selection_range(0, "end")
            self.borders()
        except RuntimeError as error:
            self.status.configure(text=str(error), fg=RED)
        else:
            self.total.configure(text=money(due))
            self.saved.configure(text=f"You save {money(saving)}")

    def reset(self, event=None):
        self.amount.set("5.00")
        self.discount.set("20")
        self.inputs[0].focus_set()
        self.inputs[0].selection_range(0, "end")
        self.submit()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="check the library without a display")
    args = parser.parse_args()
    if args.check:
        try:
            due, _ = quote(load_price(), "5.00", "20")
        except RuntimeError as error:
            sys.exit(str(error))
        if due != 400:
            sys.exit(REBUILD)
        print(money(due))
        return
    try:
        root = tk.Tk()
    except tk.TclError:
        sys.exit("Open the app in a graphical desktop session with Tkinter available.")
    try:
        price = load_price()
    except RuntimeError as error:
        root.withdraw()
        messagebox.showerror("Sale price", str(error), parent=root)
        root.destroy()
        sys.exit(1)
    Calculator(root, price)
    root.mainloop()


if __name__ == "__main__":
    main()
