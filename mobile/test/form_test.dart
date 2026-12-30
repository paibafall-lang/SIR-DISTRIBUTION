import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sir_distribution/main.dart' as sir;

void main() {
  testWidgets('Récapitulatif en attente, en lecture seule', (tester) async {
    sir.fields = List<Map<String, dynamic>>.from(
      jsonDecode(await rootBundle.loadString('fields.json')),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: sir.Editor({
          'step': 6,
          'queued': true,
          'files': <String>[],
          '3': 'Agent A',
          '15': 'L1, L2',
          '22': 'Accès limité',
        }),
      ),
    );
    expect(find.text('Agent A'), findsOneWidget);
    expect(find.text('L1, L2'), findsOneWidget);
    expect(find.text('Accès limité'), findsOneWidget);
    expect(find.text('Confirmer la mise en attente'), findsNothing);
  });
}
