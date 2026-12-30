import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:sir_distribution/main.dart' as sir;
import 'package:uuid/uuid.dart';

// Isolated Compose network only. The application client always requires HTTPS.
class ComposeClient extends sir.Client {
  ComposeClient(super.token);
  @override
  Uri uri(String path) => Uri.parse('http://api:8080/api/v1/$path');
}

void main() {
  final token = Platform.environment['SIR_TEST_TOKEN'];
  test('Dépôt Flutter et reprise sur le serveur de recette', () async {
    final client = ComposeClient(token!);
    expect((await client.get('me'))['zone'], 'SDDV');
    final dir = await Directory.systemTemp.createTemp();
    addTearDown(() => dir.delete(recursive: true));
    final file = await File(
      '${dir.path}/piece.pdf',
    ).writeAsString('%PDF-1.4\n%%EOF');
    final draft = <String, dynamic>{
      'id': const Uuid().v4(),
      'files': [file.path],
      '1': '2026-01-31',
      '2': '09:42',
      '3': 'Agent A',
      '4': 'Autre',
      '4x': 'Test',
      '5': 'Chauffeur A',
      '6': 'Recherche de défaut',
      '7': 'SDDV',
      '8': 'F01',
      '10': 'P01',
      '11': 'P02',
      '13': 'Néant, essai concluant',
      '14': '15,5',
      '15': 'Aucun',
      '16': 'Aucune, essai concluant',
      '17': 'Néant, essai concluant',
      '18': 'Essai concluant',
      '19': 'Néant, essai concluant',
      '20': 'Néant, essai concluant',
      '22': 'RAS',
    };
    final report = await client.submit(draft);
    expect(report['number'], startsWith('IR-'));
    expect(report['files'].length, 1);
    expect((await client.submit(draft))['number'], report['number']);
    final copy = await client.get("interventions/${report['id']}");
    expect(copy['history'].length, 1);
    draft['22'] = 'Changement concurrent';
    await expectLater(
      client.submit(draft),
      throwsA(isA<sir.ApiFailure>().having((e) => e.code, 'HTTP', 409)),
    );
  }, skip: token == null);
}
