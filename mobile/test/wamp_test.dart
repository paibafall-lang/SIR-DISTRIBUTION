import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:sir_distribution/main.dart' as sir;

void main() {
  final token = Platform.environment['SIR_WAMP_TEST_TOKEN'];
  test('SIR REST local avec le client mobile', () async {
    final client = sir.Client(token!);
    expect((await client.get('me'))['capability'], 'submit');
    expect((await client.get('fields'))['version'], 1);
    expect(await client.get('interventions'), isA<List>());
  }, skip: token == null);
}
