import 'dart:js_interop';

import '../lib/web_price.dart';
import 'cases.dart';

@JS('checkedPrices')
external set checkedPrices(bool passed);

void main() {
  final price = BlastoPrice.bundled();
  checkPrices(price.cents);
  price.close();
  price.close();
  expect<StateError>(() => price.cents(500, 20));
  checkedPrices = true;
}
