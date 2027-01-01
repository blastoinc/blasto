import 'dart:io';

import 'package:blasto_price/blasto_price.dart';

import 'cases.dart';

void main(List<String> args) {
  if (args.first == 'unlinked') {
    expect<ArgumentError>(() => BlastoPrice.linked());
    return;
  }
  if (args.first == 'linked') {
    final first = BlastoPrice.linked();
    final second = BlastoPrice.linked();
    first.close();
    first.close();
    expect<StateError>(() => first.cents(500, 20));
    try {
      checkPrices(second.cents);
    } finally {
      second.close();
    }
    print('606 host prices and independent handles passed.');
    return;
  }
  if (args.first == 'missing') {
    expect<FileSystemException>(() => BlastoPrice.bundled());
    return;
  }
  final price = args.first == 'bundled'
      ? BlastoPrice.bundled()
      : BlastoPrice.open(Directory(args.first));
  try {
    checkPrices(price.cents);
    for (final bound in [-9223372036854775807 - 1, 9223372036854775807]) {
      expect<RangeError>(() => price.cents(bound, 0));
      expect<RangeError>(() => price.cents(500, bound));
    }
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
