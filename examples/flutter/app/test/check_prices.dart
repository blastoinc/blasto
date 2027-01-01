import 'package:blasto_price/blasto_price.dart';
import 'package:material_ui/material_ui.dart';

import '../../test/cases.dart';

// Run this entry point on a test device to exercise the packaged library.
void main() {
  var message = 'Price check failed';
  try {
    final price = BlastoPrice.bundled();
    try {
      checkPrices(price.cents);
    } finally {
      price.close();
    }
    expect<StateError>(() => price.cents(500, 20));
    message = '606 prices passed';
  } catch (error) {
    debugPrint('Price check failed: $error');
  }
  runApp(
    MaterialApp(
      home: Scaffold(body: Center(child: Text(message))),
    ),
  );
}
