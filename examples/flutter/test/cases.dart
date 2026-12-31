void expect<T extends Object>(void Function() action) {
  try {
    action();
  } on T {
    return;
  }
  throw StateError('Expected $T.');
}

void checkPrices(int Function(int, int) cents) {
  for (final original in [0, 1, 99, 100, 101, 4294967295]) {
    for (var pct = 0; pct <= 100; pct++) {
      final expected = original - (original * pct + 99) ~/ 100;
      if (cents(original, pct) != expected) {
        throw StateError('Wrong price for $original cents at $pct%.');
      }
    }
  }
  for (final amount in [-1, 4294967296]) {
    expect<RangeError>(() => cents(amount, 0));
  }
  for (final pct in [-1, 101, 256]) {
    expect<RangeError>(() => cents(500, pct));
  }
  if (cents(500, 20) != 400) throw StateError('Recovery failed.');
}
