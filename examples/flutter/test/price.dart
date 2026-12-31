import 'dart:io';

import 'package:blasto_price/blasto_price.dart';

void expect<T extends Object>(void Function() action) {
  try {
    action();
  } on T {
    return;
  }
  throw StateError('Expected $T.');
}

void check(BlastoPrice price) {
  for (final original in [0, 1, 99, 100, 101, 4294967295]) {
    for (var pct = 0; pct <= 100; pct++) {
      final expected = original - (original * pct + 99) ~/ 100;
      if (price.cents(original, pct) != expected) {
        throw StateError('Wrong price for $original cents at $pct%.');
      }
    }
  }
  const minInt = -9223372036854775807 - 1;
  const maxInt = 9223372036854775807;
  for (final amount in [-1, 4294967296, minInt, maxInt]) {
    expect<RangeError>(() => price.cents(amount, 0));
  }
  for (final pct in [-1, 101, 256, minInt, maxInt]) {
    expect<RangeError>(() => price.cents(500, pct));
  }
  if (price.cents(500, 20) != 400) throw StateError('Recovery failed.');
}

void main(List<String> args) {
  if (args.first == 'missing') {
    expect<FileSystemException>(() => BlastoPrice.bundled());
    return;
  }
  final price = args.first == 'bundled'
      ? BlastoPrice.bundled()
      : BlastoPrice.open(Directory(args.first));
  try {
    check(price);
  } finally {
    price.close();
  }
  price.close();
  expect<StateError>(() => price.cents(500, 20));

  // The error library returns a sentinel value alongside each nonzero status.
  final errors = BlastoPrice.open(Directory(args[1]));
  try {
    expect<StateError>(() => errors.cents(0, 0)); // 123 exceeds the original.
    expect<StateError>(() => errors.cents(1, 0));
    expect<RangeError>(() => errors.cents(2, 0));
    expect<PriceCalculationFailed>(() => errors.cents(3, 0));
    expect<StateError>(() => errors.cents(99, 0));
  } finally {
    errors.close();
  }
  print('606 prices, bounds, recovery, close and status mapping passed.');
}
