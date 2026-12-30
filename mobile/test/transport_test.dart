import 'dart:convert';
import 'dart:io';
import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:sir_distribution/main.dart' as sir;

class TestClient extends sir.Client {
  TestClient() : super('test');
  late http.MultipartRequest last;
  Map<String, dynamic> response = {'number': 'IR-test', 'client_uuid': 'local'};
  @override
  Uri uri(String path) => Uri.https('example.invalid', '/api/v1/$path');
  @override
  Future<http.StreamedResponse> execute(http.BaseRequest req) async {
    last = req as http.MultipartRequest;
    return http.StreamedResponse(
      Stream.value(utf8.encode(jsonEncode(response))),
      201,
    );
  }
}

void main() {
  test('Renvoi du même UUID, manifeste et version de correction', () async {
    final dir = await Directory.systemTemp.createTemp();
    addTearDown(() => dir.delete(recursive: true));
    final file = await File('${dir.path}/test.pdf').writeAsString('%PDF-1.4');
    final client = TestClient();
    final draft = <String, dynamic>{
      'id': 'local',
      'files': [file.path],
      '1': '2026-01-01',
      'queued': true,
    };
    await client.submit(draft);
    final payload = client.last.fields['payload']!;
    expect(jsonDecode(payload), {
      'uuid': 'local',
      'answers': {'1': '2026-01-01'},
      'sha256': [sha256.convert(utf8.encode('%PDF-1.4')).toString()],
    });
    expect(client.last.files.single.field, 'file0');
    await client.submit(draft);
    expect(client.last.fields['payload'], payload);
    draft['base'] = {'version': 3, 'id': 7};
    await client.submit(draft);
    expect(client.last.url.path, '/api/v1/interventions/7/resubmit');
    expect(jsonDecode(client.last.fields['payload']!)['version'], 3);
    expect(
      jsonDecode(client.last.fields['payload']!).containsKey('uuid'),
      false,
    );
    client.response = {'number': 'IR-autre', 'client_uuid': 'autre'};
    await expectLater(client.submit(draft), throwsA(isA<sir.ApiFailure>()));
  });
}
