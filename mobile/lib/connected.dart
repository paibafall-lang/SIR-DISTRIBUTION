part of 'main.dart';

typedef Data = Map<String, dynamic>;
const localWamp = kDebugMode && bool.fromEnvironment('SIR_WAMP');
const wampPort = int.fromEnvironment('SIR_WAMP_PORT', defaultValue: 18080);
const endpoint = localWamp
    ? 'http://127.0.0.1:$wampPort/SIR-API/v1'
    : String.fromEnvironment('SIR_API');
const storage = FlutterSecureStorage();

Future<void> storeLocal(Data d) async {
  await db.insert('outbox', {
    'id': d['scope'] + ':' + d['id'],
    'scope': d['scope'],
    'body': jsonEncode(d),
  }, conflictAlgorithm: ConflictAlgorithm.replace);
}

class ApiFailure implements Exception {
  final int code;
  final String reason;
  ApiFailure(this.code, this.reason);
}

class Client {
  final String token;
  Client(this.token);
  Uri uri(String path) {
    final base = Uri.parse(endpoint);
    if ((!localWamp && base.scheme != 'https') ||
        base.host.isEmpty ||
        base.userInfo.isNotEmpty ||
        base.hasQuery ||
        base.hasFragment) {
      throw ApiFailure(
        0,
        'Configurer SIR_API avec une adresse HTTPS approuvée',
      );
    }
    final root = endpoint.endsWith('/')
        ? endpoint.substring(0, endpoint.length - 1)
        : endpoint;
    return Uri.parse('$root/$path');
  }

  Future<http.StreamedResponse> execute(http.BaseRequest req) async {
    req.followRedirects = false;
    if (token.isNotEmpty) req.headers['Authorization'] = 'Bearer $token';
    final response = await req.send().timeout(
      req is http.MultipartRequest
          ? const Duration(minutes: 3)
          : const Duration(seconds: 15),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final error = await response.stream.bytesToString();
      String message = 'Erreur HTTP ${response.statusCode}';
      try {
        message = jsonDecode(error)['error'] as String;
      } on FormatException {
        /* réponse du proxy */
      }
      throw ApiFailure(response.statusCode, message);
    }
    return response;
  }

  Future<Client> login(String login, String password) async {
    final req = http.Request('POST', uri('login'));
    req.headers['Content-Type'] = 'application/json; charset=utf-8';
    req.body = jsonEncode({'login': login, 'password': password});
    final response = await execute(req);
    final result = jsonDecode(await response.stream.bytesToString());
    return Client(result['token'] as String);
  }

  Future<void> revoke() async {
    try {
      final response = await execute(http.Request('POST', uri('logout')));
      await response.stream.drain<void>();
    } catch (_) {
      /* Local logout also works offline. */
    }
  }

  Future<dynamic> get(String path) async {
    final response = await execute(http.Request('GET', uri(path)));
    return jsonDecode(await response.stream.bytesToString());
  }

  Future<Data> submit(Data draft) async {
    final base = draft['base'];
    final req = http.MultipartRequest(
      'POST',
      uri(
        base == null ? 'interventions' : "interventions/${base['id']}/resubmit",
      ),
    );
    final hashes = <String>[];
    for (final String path in draft['files']) {
      final hash = await sha256.bind(File(path).openRead()).first;
      req.files.add(
        await http.MultipartFile.fromPath('file${hashes.length}', path),
      );
      hashes.add(hash.toString());
    }
    req.fields['payload'] = jsonEncode({
      if (base == null) 'uuid': draft['id'] else 'version': base['version'],
      'answers': wireAnswers(draft),
      'sha256': hashes,
    });
    final res = await execute(req);
    final Data report = jsonDecode(await res.stream.bytesToString());
    if (report['client_uuid'] != draft['id'] || report['number'] == null)
      throw ApiFailure(0, 'Réception non confirmée');
    return report;
  }

  Future<String> copyFile(Data row, int i) async {
    final meta = row['files'][i];
    final res = await execute(
      http.Request('GET', uri("interventions/${row['id']}/files/$i")),
    );
    final dir = await getApplicationDocumentsDirectory();
    final file = File(
      '${dir.path}/${const Uuid().v4()}-${Uri.encodeComponent(meta['name'])}',
    );
    await res.stream.pipe(file.openWrite());
    if ((await sha256.bind(file.openRead()).first).toString() != meta['sha256'])
      throw ApiFailure(0, 'Pièce incomplète');
    return file.path;
  }
}

Data wireAnswers(Data d) => {
  for (final e in d.entries)
    if (RegExp(r'^([1-9]|1[0-9]|20|22)x?$').hasMatch(e.key)) e.key: e.value,
};

class Connected extends StatefulWidget {
  const Connected({super.key});
  @override
  State<Connected> createState() => _ConnectedState();
}

class _ConnectedState extends State<Connected> {
  final input = TextEditingController();
  final password = TextEditingController();
  bool offline = false;
  bool reachable = false;
  Future<void> mode(bool value) async {
    setState(() {
      offline = value;
      message = value
          ? 'Enregistrement sur cet appareil. Les envois attendront la reconnexion.'
          : '';
    });
    await storage.write(key: '$key-mode', value: value ? 'offline' : 'online');
    if (!value && mounted) await sync();
  }

  final key = 'sir-${sha256.convert(utf8.encode(endpoint))}';
  Client? client;
  Data? me;
  bool busy = true, editing = false;
  String message = '';
  String refSummary = '';
  List<Data> local = [], remote = [];
  StreamSubscription<List<ConnectivityResult>>? watch;
  Timer? timer;
  String get scope =>
      jsonEncode([endpoint, me!['id'], me!['name'], me!['zone']]);
  bool may(String op) => me?['permissions'].contains(op) == true;
  bool get expired =>
      me != null &&
      !DateTime.parse("${me!['expires_at']}Z").isAfter(DateTime.now().toUtc());
  @override
  void initState() {
    super.initState();
    restore();
    watch = Connectivity().onConnectivityChanged.listen((state) {
      if (!state.contains(ConnectivityResult.none) &&
          me != null &&
          !busy &&
          !editing)
        sync();
    });
    timer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (expired && !busy && !editing) logout('Session expirée');
    });
  }

  @override
  void dispose() {
    watch?.cancel();
    timer?.cancel();
    input.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> restore() async {
    try {
      final saved = await storage.read(key: key);
      if (saved != null) {
        final info = jsonDecode(saved);
        offline = await storage.read(key: '$key-mode') == 'offline';
        me = info['me'];
        client = Client(info['token']);
        if (expired) {
          await logout('Session expirée');
          return;
        }
        await load();
        final savedRefs = await db.query(
          'mobile_catalog',
          where: 'scope=?',
          whereArgs: [scope],
        );
        if (savedRefs.isNotEmpty)
          setCatalog(jsonDecode(savedRefs.first['body'] as String));
        final cached = await db.query(
          'cached_reports',
          where: 'scope=?',
          whereArgs: [scope],
        );
        if (cached.isNotEmpty)
          remote = (jsonDecode(cached.first['body'] as String) as List)
              .cast<Data>();
      }
    } catch (_) {
      message = 'Impossible de restaurer la session';
    }
    if (mounted) {
      setState(() => busy = false);
      if (me != null) sync();
    }
  }

  Future<void> load() async {
    final records = await db.query(
      'outbox',
      where: 'scope=?',
      whereArgs: [scope],
      orderBy: 'rowid DESC',
    );
    local = records
        .map((r) => jsonDecode(r['body'] as String) as Data)
        .toList();
  }

  Future<void> logout(String reason) async {
    if (!offline && client != null) unawaited(client!.revoke());
    offline = false;
    reachable = false;
    setCatalog({});
    me = null;
    client = null;
    remote = [];
    local = [];
    message = reason;
    busy = false;
    await storage.delete(key: key);
    if (mounted) setState(() {});
  }

  void setCatalog(Data data) {
    mobileLists = Data.from(data['lists'] ?? {});
    branches = List<Data>.from(data['branches'] ?? []);
    refSummary = data.isEmpty
        ? ''
        : '${branches.length} feeders · ${branches.fold<int>(0, (n, b) => n + (b["posts"] as List).length)} postes';
  }

  Future<void> sync() async {
    if (offline || busy || editing || !mounted) return;
    setState(() => busy = true);
    try {
      if (expired) {
        await logout('Session expirée');
        return;
      }
      if (client == null &&
          !localWamp &&
          (input.text.trim().isEmpty || password.text.isEmpty)) {
        message = 'Indiquez votre identifiant et votre mot de passe.';
        return;
      }
      final api =
          client ??
          (localWamp
              ? Client(input.text.trim())
              : await Client('').login(input.text.trim(), password.text));
      final Data current = await api.get('me');
      if (!current['permissions'].contains('read') ||
          me != null &&
              (me!['id'] != current['id'] || me!['zone'] != current['zone'])) {
        await logout('Accès refusé ou périmètre modifié');
        return;
      }
      if (!mounted) return;
      input.clear();
      password.clear();
      reachable = true;
      await storage.write(
        key: key,
        value: jsonEncode({'token': api.token, 'me': current}),
      );
      client = api;
      me = current;
      await load();
      final catalog = await api.get('fields');
      if (catalog['version'] != 1 ||
          jsonEncode(catalog['fields']) != jsonEncode(fields)) {
        message =
            'Référentiel modifié. Mettez à jour l’application avant transmission.';
        return;
      }
      bool catalogFailed = false;
      if (!localWamp) {
        try {
          final Data refs = await api.get('catalog');
          if (refs['branches'] is! List || refs['lists'] is! Map)
            throw const FormatException();
          await db.insert('mobile_catalog', {
            'scope': scope,
            'body': jsonEncode(refs),
          }, conflictAlgorithm: ConflictAlgorithm.replace);
          setCatalog(refs);
        } catch (e) {
          if (e is ApiFailure && [401, 403].contains(e.code)) rethrow;
          catalogFailed = true;
        }
      }
      for (final d in local) {
        if (!mounted) return;
        if (d['queued'] != true || d['errorCode'] == 409) continue;
        try {
          if (!may(d['base'] == null ? 'submit' : 'resubmit'))
            throw ApiFailure(403, 'Action interdite');
          if (mounted) setState(() => message = 'Transmission en cours');
          await api.submit(d);
          await db.delete(
            'outbox',
            where: 'id=?',
            whereArgs: ["$scope:${d['id']}"],
          );
        } on ApiFailure catch (e) {
          if (e.code == 401) rethrow;
          d['errorCode'] = e.code;
          d['error'] = e.reason;
          await storeLocal(d);
        }
      }
      await load();
      final reports = <Data>[];
      while (true) {
        final List batch = await api.get(
          reports.isEmpty
              ? 'interventions'
              : "interventions?before=${reports.last['id']}",
        );
        reports.addAll(batch.cast<Data>());
        if (batch.length < 50) break;
      }
      await db.insert('cached_reports', {
        'scope': scope,
        'body': jsonEncode(reports),
      }, conflictAlgorithm: ConflictAlgorithm.replace);
      remote = reports;
      message =
          '${catalogFailed ? "Référentiels non actualisés" : "Synchronisation terminée"} • ${local.where((r) => r['queued'] == true).length} en attente ou à traiter';
    } on ApiFailure catch (e) {
      if (e.code == 401 || e.code == 403)
        await logout(e.reason);
      else
        message = e.reason;
    } catch (_) {
      reachable = false;
      message = me == null
          ? 'Connexion impossible. Vérifiez le réseau et réessayez.'
          : 'Synchronisation interrompue. Vérifiez la file locale.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> edit(Data d) async {
    if (editing || busy || expired) return;
    editing = true;
    await Navigator.push(context, MaterialPageRoute(builder: (_) => Editor(d)));
    editing = false;
    if (!mounted) return;
    await load();
    if (mounted) {
      setState(() {});
      if (d['queued'] == true || expired) await sync();
    }
  }

  Data fresh() {
    final now = DateTime.now().toIso8601String();
    return {
      'id': const Uuid().v4(),
      'scope': scope,
      'step': 0,
      'files': <String>[],
      '1': now.substring(0, 10),
      '2': now.substring(11, 16),
      if (me!['zone'] != '*') '7': me!['zone'] else 'chooseZone': true,
    };
  }

  Future<void> discard(Data row) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Supprimer la copie locale ?'),
        content: const Text('Le dossier serveur restera inchangé.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Annuler'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Supprimer'),
          ),
        ],
      ),
    );
    if (!mounted || busy || ok != true || me == null) return;
    await db.delete(
      'outbox',
      where: 'id=? AND scope=?',
      whereArgs: ["$scope:${row['id']}", scope],
    );
    await load();
    if (mounted) setState(() {});
  }

  Future<void> history(Data row) async {
    setState(() => busy = true);
    try {
      final report = await client!.get("interventions/${row['id']}");
      if (mounted)
        await showDialog<void>(
          context: context,
          builder: (dialog) => SimpleDialog(
            title: const Text('Historique'),
            children: [
              for (final h in report['history'])
                ListTile(
                  title: Text("${h['state']} • ${h['actor']}"),
                  subtitle: Text(
                    "${h['happened_at']} UTC\n${h['comment_text']}",
                  ),
                ),
            ],
          ),
        );
    } on ApiFailure catch (e) {
      if (e.code == 401) {
        await logout(e.reason);
      } else {
        message = e.reason;
      }
    } catch (_) {
      message = 'Historique indisponible';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> correct(Data row) async {
    setState(() => busy = true);
    Data? draft;
    try {
      final paths = <String>[];
      for (int i = 0; i < row['files'].length; i++) {
        paths.add(await client!.copyFile(row, i));
      }
      draft = {
        ...fresh(),
        ...row['answers'],
        'id': row['client_uuid'],
        'base': {'id': row['id'], 'version': row['version']},
        'files': paths,
      };
    } catch (_) {
      message = 'Correction indisponible. Vérifier la connexion et les droits.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
    if (mounted && draft != null) await edit(draft);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('SIR Distribution')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (busy) const LinearProgressIndicator(),
            Text(message),
            if (me == null) ...[
              TextField(
                controller: input,
                obscureText: localWamp,
                autocorrect: false,
                decoration: const InputDecoration(
                  labelText: localWamp
                      ? 'Jeton de test'
                      : 'Identifiant ou adresse e-mail',
                ),
              ),
              if (!localWamp) ...[
                const SizedBox(height: 12),
                TextField(
                  controller: password,
                  obscureText: true,
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: const InputDecoration(
                    labelText: 'Mot de passe SIRDD',
                  ),
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 14),
                  child: Text(
                    'La première connexion nécessite Internet. Après connexion, vous pouvez travailler hors ligne sur cet appareil pendant 7 jours.',
                  ),
                ),
              ],
              const SizedBox(height: 8),
              FilledButton(
                onPressed: busy ? null : sync,
                child: const Text('Se connecter'),
              ),
            ] else ...[
              heading(me!['name'].toString()),
              if (refSummary.isNotEmpty) Text(refSummary),
              SwitchListTile(
                value: offline,
                onChanged: busy ? null : mode,
                title: const Text('Mode déconnecté'),
                subtitle: Text(
                  offline
                      ? 'SQLite • envois suspendus'
                      : reachable
                      ? 'Connecté • synchronisation activée'
                      : 'Données locales • en attente du réseau',
                ),
              ),
              if (may('submit'))
                FilledButton(
                  onPressed: busy ? null : () => edit(fresh()),
                  child: const Text('Nouvelle intervention'),
                ),
              if (!offline)
                OutlinedButton(
                  onPressed: busy ? null : sync,
                  child: const Text('Actualiser et synchroniser'),
                ),
              heading('File locale'),
              for (final d in local)
                Card(
                  child: Column(
                    children: [
                      ListTile(
                        title: Text(
                          "${d['1']} • ${d['errorCode'] == 409 ? 'Conflit' : d['error'] ?? (d['queued'] == true ? 'En attente' : 'Brouillon')}",
                        ),
                        onTap: busy ? null : () => edit(d),
                      ),
                      if (d['queued'] != true ||
                          d['errorCode'] == 409 ||
                          d['errorCode'] == 422)
                        TextButton(
                          onPressed: busy ? null : () => discard(d),
                          child: const Text('Supprimer la copie locale'),
                        ),
                      if (d['errorCode'] == 409)
                        for (final r in remote.where(
                          (r) => r['client_uuid'] == d['id'],
                        ))
                          for (final f in fields.where(
                            (f) =>
                                f['id'] != '21' &&
                                d[f['id']] != r['answers'][f['id']],
                          ))
                            Text(
                              "${f['label']} • Local ${d[f['id']]} • Serveur ${r['answers'][f['id']]}",
                            ),
                      if (d['errorCode'] == 422)
                        TextButton(
                          onPressed: busy
                              ? null
                              : () => edit({
                                  ...d,
                                  'queued': false,
                                  'errorCode': null,
                                  'error': null,
                                  'step': 0,
                                }),
                          child: const Text('Rectifier la saisie'),
                        ),
                    ],
                  ),
                ),
              heading(
                offline || !reachable
                    ? 'Derniers dossiers synchronisés'
                    : 'Dossiers serveur',
              ),
              for (final r in remote)
                ExpansionTile(
                  title: Text("${r['number']} • ${r['state']}"),
                  children: [
                    for (final f in fields.where((f) => f['id'] != '21'))
                      ListTile(
                        title: Text(f['label']),
                        subtitle: Text(
                          "${r['answers'][f['id']] ?? '—'} ${r['answers']["${f['id']}x"] ?? ''}",
                        ),
                      ),
                    TextButton(
                      onPressed: busy || offline ? null : () => history(r),
                      child: const Text('Voir l’historique et les motifs'),
                    ),
                    if (r['state'] == 'À corriger' &&
                        (r['files'].isEmpty || may('files')) &&
                        may('resubmit') &&
                        !local.any((d) => d['id'] == r['client_uuid']))
                      TextButton(
                        onPressed: busy || offline ? null : () => correct(r),
                        child: const Text('Corriger'),
                      ),
                  ],
                ),
              TextButton(
                onPressed: busy ? null : () => logout('Session fermée'),
                child: const Text('Déconnexion'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
