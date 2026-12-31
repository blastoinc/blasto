import 'dart:io';

import 'package:blasto_price/blasto_price.dart';
import 'package:blasto_sale/main.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('uses the real price library and shows a valid zero', (
    tester,
  ) async {
    const path = String.fromEnvironment('BLASTO_KIT');
    expect(
      path,
      isNotEmpty,
      reason: 'Pass --dart-define=BLASTO_KIT=/path/to/kit',
    );
    final price = BlastoPrice.open(Directory(path));
    await tester.pumpWidget(SaleApp(open: () => price));
    expect(find.text('400 cents'), findsOneWidget);
    await tester.tap(find.byType(Slider));
    await tester.pumpAndSettle();
    expect(find.text('250 cents'), findsOneWidget);
    tester.widget<Slider>(find.byType(Slider)).onChanged!(100);
    await tester.pump();
    expect(find.text('0 cents'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    expect(() => price.cents(500, 20), throwsStateError);
  });

  testWidgets('keeps a load failure separate from a zero price', (
    tester,
  ) async {
    await tester.pumpWidget(
      SaleApp(open: () => throw const FileSystemException()),
    );
    expect(find.text('Price unavailable'), findsOneWidget);
    expect(tester.widget<Slider>(find.byType(Slider)).onChanged, isNull);
  });
}
