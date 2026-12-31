import 'package:blasto_price/blasto_price.dart'
    if (dart.library.js_interop) 'package:blasto_price/web_price.dart';
import 'package:material_ui/material_ui.dart';

void main() => runApp(const SaleApp());

class SaleApp extends StatefulWidget {
  const SaleApp({super.key, this.open = BlastoPrice.bundled});

  final BlastoPrice Function() open;

  @override
  State<SaleApp> createState() => _SaleAppState();
}

class _SaleAppState extends State<SaleApp> {
  BlastoPrice? _price;
  int _discount = 20;
  int? _due;

  @override
  void initState() {
    super.initState();
    try {
      _price = widget.open();
      _due = _price!.cents(500, _discount);
    } catch (_) {
      // A missing library or a failed calculation must never look like a sale.
      _due = null;
    }
  }

  void _change(double percent) {
    setState(() {
      _discount = percent.round();
      try {
        _due = _price!.cents(500, _discount);
      } catch (_) {
        _due = null;
      }
    });
  }

  @override
  void dispose() {
    _price?.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Sale price',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(colorSchemeSeed: const Color(0xff006554)),
      home: Scaffold(
        body: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 400),
            child: ListView(
              shrinkWrap: true,
              padding: const EdgeInsets.all(24),
              children: [
                const Text('Original price  ·  500 cents'),
                const SizedBox(height: 16),
                Semantics(
                  liveRegion: true,
                  child: Text(
                    _due == null ? 'Price unavailable' : '$_due cents',
                    style: const TextStyle(
                      fontSize: 32,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Text('Discount  ·  $_discount%'),
                Slider(
                  value: _discount.toDouble(),
                  max: 100,
                  divisions: 100,
                  semanticFormatterCallback: (n) => '${n.round()}% off',
                  onChanged: _due == null ? null : _change,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
