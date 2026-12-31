import 'dart:js_interop';

@JS('blastoSale')
external _Kit? get _kit;

extension type _Kit(JSObject _) implements JSObject {
  external double price(int original, int discount);
}

/// Calls the browser module loaded before Flutter starts.
final class BlastoPrice {
  _Kit? _module;

  BlastoPrice._(this._module);

  factory BlastoPrice.bundled() {
    final module = _kit;
    if (module == null) throw StateError('Price module unavailable.');
    return BlastoPrice._(module);
  }

  int cents(int original, int discount) {
    final module = _module;
    if (module == null) throw StateError('The price handle is closed.');
    RangeError.checkValueInInterval(original, 0, 4294967295, 'original');
    RangeError.checkValueInInterval(discount, 0, 100, 'discount');
    final value = module.price(original, discount);
    if (!value.isFinite ||
        value < 0 ||
        value > original ||
        value != value.truncateToDouble()) {
      throw StateError('Unexpected price reply.');
    }
    return value.toInt();
  }

  void close() => _module = null;
}
