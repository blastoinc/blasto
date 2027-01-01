import 'dart:ffi';
import 'dart:io';

final class _Result extends Struct {
  @Int64()
  external int status;

  @Int64()
  external int value;
}

typedef _NativePrice = _Result Function(Uint32, Int64, Int64);
typedef _Calculate = _Result Function(int, int, int);

/// The library accepted the input but could not calculate the price.
final class PriceCalculationFailed implements Exception {
  const PriceCalculationFailed();
}

/// A synchronous binding for the version 1 price helper on Linux, Android and iOS.
final class BlastoPrice {
  final DynamicLibrary? _ownedLibrary;
  final _Calculate _calculate;
  bool _closed = false;

  BlastoPrice._(this._ownedLibrary, this._calculate);

  static _Calculate _lookup(DynamicLibrary library) =>
      library.lookupFunction<_NativePrice, _Calculate>(
        'blasto_v1_u32_u8_to_u32_price',
      );

  /// Use the price symbol already linked into the app. The app owns the code.
  factory BlastoPrice.linked() =>
      BlastoPrice._(null, _lookup(DynamicLibrary.process()));

  /// Use only a trusted kit built for the current host.
  factory BlastoPrice.open(Directory kit) {
    if (!Platform.isLinux) {
      throw UnsupportedError('Opening a kit directory requires Linux.');
    }
    final folder = kit.absolute.path.replaceFirst(RegExp(r'/+$'), '');
    final path = '$folder/libblasto.so';
    if (FileSystemEntity.typeSync(folder, followLinks: false) !=
            FileSystemEntityType.directory ||
        FileSystemEntity.typeSync(path, followLinks: false) !=
            FileSystemEntityType.file) {
      throw const FileSystemException('Expected a regular price library.');
    }
    return BlastoPrice._load(path);
  }

  factory BlastoPrice._load(String path) {
    final library = DynamicLibrary.open(path);
    try {
      return BlastoPrice._(library, _lookup(library));
    } catch (_) {
      library.close();
      rethrow;
    }
  }

  /// Use the iOS app symbol, Android app library or bundled Linux kit.
  factory BlastoPrice.bundled() {
    if (Platform.isIOS) return BlastoPrice.linked();
    if (Platform.isAndroid) {
      return BlastoPrice._load('libblasto_price.so');
    }
    final base = File(Platform.resolvedExecutable).parent;
    return BlastoPrice.open(Directory('${base.path}/lib'));
  }

  /// Return the sale price in whole cents. A valid result can be zero.
  int cents(int original, int discount) {
    if (_closed) throw StateError('The price library is closed.');
    // Pass both signed inputs intact. Blasto validates them before narrowing.
    final reply = _calculate(1, original, discount);
    return switch (reply.status) {
      0 when reply.value >= 0 && reply.value <= original => reply.value,
      1 => throw StateError('Incompatible price ABI.'),
      2 => throw RangeError(
        'Expected cents in 0..4294967295 and discount in 0..100.',
      ),
      3 => throw const PriceCalculationFailed(),
      _ => throw StateError('Unexpected price reply.'),
    };
  }

  void close() {
    if (_closed) return;
    _closed = true;
    _ownedLibrary?.close();
  }
}
