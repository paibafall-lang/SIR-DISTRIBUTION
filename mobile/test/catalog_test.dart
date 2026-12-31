import 'package:flutter_test/flutter_test.dart';
import 'package:sir_distribution/main.dart' as sir;

void main() {
  test('Référentiels synchronisés et filtrage du réseau hors ligne', () {
    sir.branches = [
      {
        'station': 'S1',
        'feeder': 'F1',
        'posts': ['A', 'B'],
      },
      {
        'station': 'S2',
        'feeder': 'F2',
        'posts': ['C'],
      },
    ];
    sir.mobileLists = {
      '5': ['Test · 001'],
    };
    final draft = {'scope': 'demo', '9': 'S1', '8': 'F1'};
    List<String> options(String id) =>
        sir.fieldOptions({'id': id, 'type': 'select', 'options': []}, draft);
    expect(options('5'), ['Test · 001']);
    expect(options('9'), ['S1', 'S2']);
    expect(options('8'), ['F1']);
    expect(options('10'), ['A', 'B']);
    expect(options('11'), ['A', 'B']);
    draft['9'] = 'S2';
    draft.remove('8');
    expect(options('8'), ['F2']);
    expect(options('11'), isEmpty);
  });
}
