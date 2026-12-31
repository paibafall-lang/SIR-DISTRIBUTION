import 'dart:async';
import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:http/http.dart' as http;
import 'package:crypto/crypto.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'dart:convert';
import 'dart:io';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';
import 'package:uuid/uuid.dart';

part 'connected.dart';

const green = Color(0xff00853f);
const dark = Color(0xff063b28);
late Database db;
Data mobileLists = {};
List<Data> branches = [];
String stationOf(Data branch) =>
    branch['station'] == '' ? 'Sans sous-station' : branch['station'];
List<String> fieldOptions(Data f, Data draft) {
  final id = f['id'];
  final linked = draft['scope'] != null && branches.isNotEmpty;
  Iterable<dynamic> values =
      (draft['scope'] == null ? null : mobileLists[id]) ?? f['options'];
  if (linked) {
    final feeders = branches.where((b) => stationOf(b) == draft['9']);
    if (id == '9') values = branches.map(stationOf);
    if (id == '8')
      values = feeders
          .where((b) => (b['posts'] as List).isNotEmpty)
          .map((b) => b['feeder']);
    if (id == '10' || id == '11')
      values = feeders
          .where((b) => b['feeder'] == draft['8'])
          .expand((b) => b['posts'] as List);
  }
  final options = values.cast<String>().toSet();
  if (draft[id] is String && draft[id] != '' && f['type'] == 'select')
    options.add(draft[id]);
  return options.toList();
}

late List<Map<String, dynamic>> fields;

Future<void> initializeStorage() async {
  fields = List<Map<String, dynamic>>.from(
    jsonDecode(await rootBundle.loadString('fields.json')),
  );
  db = await openDatabase(
    'terrain.db',
    version: 1,
    onCreate: (db, _) =>
        db.execute('CREATE TABLE drafts (id TEXT PRIMARY KEY, body TEXT)'),
  );
  await db.execute(
    'CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, scope TEXT NOT NULL, body TEXT NOT NULL)',
  );
  await db.execute(
    'CREATE TABLE IF NOT EXISTS mobile_catalog (scope TEXT PRIMARY KEY, body TEXT NOT NULL)',
  );
  await db.execute(
    'CREATE TABLE IF NOT EXISTS cached_reports (scope TEXT PRIMARY KEY, body TEXT NOT NULL)',
  );
}

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: green, primary: green),
        scaffoldBackgroundColor: Colors.white,
        appBarTheme: const AppBarTheme(
          backgroundColor: dark,
          foregroundColor: Colors.white,
        ),
        inputDecorationTheme: const InputDecorationTheme(
          border: OutlineInputBorder(),
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            minimumSize: const Size(0, 54),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
      ),
      home: const Startup(),
    ),
  );
}

class Startup extends StatefulWidget {
  const Startup({super.key});
  @override
  State<Startup> createState() => _StartupState();
}

class _StartupState extends State<Startup> {
  late Future<void> ready = initializeStorage().timeout(
    const Duration(seconds: 30),
  );
  @override
  Widget build(BuildContext context) => FutureBuilder<void>(
    future: ready,
    builder: (context, snapshot) {
      if (snapshot.connectionState == ConnectionState.done &&
          !snapshot.hasError) {
        return endpoint.startsWith('https://')
            ? const Connected()
            : const Home();
      }
      return Scaffold(
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  heading('SIR Distribution'),
                  if (snapshot.hasError) ...[
                    const Text(
                      'Impossible d’ouvrir le stockage local. Vérifiez l’espace disponible puis réessayez.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: () => setState(() {
                        ready = initializeStorage().timeout(
                          const Duration(seconds: 30),
                        );
                      }),
                      child: const Text('Réessayer'),
                    ),
                  ] else ...[
                    const CircularProgressIndicator(),
                    const SizedBox(height: 16),
                    const Text('Ouverture des données locales…'),
                  ],
                ],
              ),
            ),
          ),
        ),
      );
    },
  );
}

Widget heading(String title) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 16),
  child: Text(
    title,
    style: const TextStyle(
      fontSize: 25,
      fontWeight: FontWeight.bold,
      color: dark,
    ),
  ),
);

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  int tab = 0;
  List<Map<String, dynamic>> rows = [];
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final data = await db.query('drafts', orderBy: 'rowid DESC');
    if (mounted)
      setState(
        () => rows = data
            .map((r) => jsonDecode(r['body'] as String) as Map<String, dynamic>)
            .toList(),
      );
  }

  Future<void> edit([Map<String, dynamic>? row]) async {
    final now = DateTime.now().toIso8601String();
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => Editor(
          row ??
              {
                'id': const Uuid().v4(),
                'step': 0,
                '1': now.substring(0, 10),
                '2': now.substring(11, 16),
                'files': <String>[],
              },
        ),
      ),
    );
    await load();
  }

  @override
  Widget build(BuildContext context) {
    final drafts = rows.where((r) => r['queued'] != true).length;
    return Scaffold(
      appBar: AppBar(
        title: const Text('SIR Distribution'),
        actions: [
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const Connected()),
            ),
            child: const Text('API', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() => tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home), label: 'Accueil'),
          NavigationDestination(
            icon: Icon(Icons.assignment_outlined),
            label: 'Interventions',
          ),
          NavigationDestination(icon: Icon(Icons.sync), label: 'Synchro'),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            label: 'Profil',
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            heading(
              [
                'Bonjour, Agent',
                'Brouillons',
                'Synchronisation',
                'Mon profil',
              ][tab],
            ),
            if (tab == 0 || tab == 2)
              StreamBuilder<List<ConnectivityResult>>(
                stream: Connectivity().onConnectivityChanged,
                builder: (_, s) => Text(
                  !s.hasData
                      ? 'Détection du réseau…'
                      : s.data!.contains(ConnectivityResult.none)
                      ? 'Hors connexion'
                      : 'Réseau disponible · Mode démo',
                ),
              ),
            if (tab == 0) ...[
              const SizedBox(height: 22),
              FilledButton.icon(
                onPressed: () => edit(),
                icon: const Icon(Icons.add),
                label: const Text('Nouvelle intervention'),
              ),
              const SizedBox(height: 20),
              Row(
                children: [
                  for (int i = 0; i < 2; i++)
                    Expanded(
                      child: Card(
                        color: i == 0
                            ? const Color(0xffeaf6ed)
                            : const Color(0xfffff7df),
                        child: InkWell(
                          onTap: () => setState(() => tab = i + 1),
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  i == 0
                                      ? Icons.description_outlined
                                      : Icons.sync,
                                  color: i == 0
                                      ? green
                                      : const Color(0xffb58000),
                                ),
                                Text(i == 0 ? 'Brouillons' : 'À synchroniser'),
                                heading(
                                  '${i == 0 ? drafts : rows.length - drafts}',
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              heading('Mes dernières interventions'),
            ],
            if (tab == 2)
              const Text('File locale uniquement. Aucun envoi au serveur.'),
            if (tab == 3)
              const Text(
                'Agent de démonstration • Données fictives uniquement.',
              ),
            if (tab != 3) ...[
              if ((tab == 0
                      ? rows.length
                      : tab == 1
                      ? drafts
                      : rows.length - drafts) ==
                  0)
                const Text('Aucune intervention'),
              for (final row in rows.where(
                (r) => tab == 0 || (r['queued'] == true) == (tab == 2),
              ))
                Card(
                  child: ListTile(
                    title: Text("${row['1']} · ${row['2']}"),
                    subtitle: Text(
                      row['queued'] == true ? 'En attente' : 'Brouillon',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => edit(row),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class Editor extends StatefulWidget {
  final Map<String, dynamic> data;
  const Editor(this.data, {super.key});
  @override
  State<Editor> createState() => _EditorState();
}

class _EditorState extends State<Editor> {
  Map<String, dynamic> get d => widget.data;
  int get step => d['step'] as int;
  List get files => d['files'] as List;
  final form = GlobalKey<FormState>();
  String error = '';
  bool busy = false;

  Future<bool> persist() async {
    try {
      if (d['scope'] != null) {
        await storeLocal(d);
        return true;
      }
      await db.insert('drafts', {
        'id': d['id'],
        'body': jsonEncode(d),
      }, conflictAlgorithm: ConflictAlgorithm.replace);
      return true;
    } catch (_) {
      if (mounted) setState(() => error = 'Échec de sauvegarde locale');
      return false;
    }
  }

  void change(String key, dynamic value) {
    setState(() {
      if (branches.isNotEmpty &&
          d['scope'] != null &&
          d[key] != value &&
          (key == '8' || key == '9')) {
        if (key == '9') d.remove('8');
        d.remove('10');
        d.remove('11');
      }
      d[key] = value;
      if (!value.toString().contains('Autre')) d.remove('${key}x');
      error = '';
    });
    persist();
  }

  Future<void> attach(bool camera) async {
    if (files.length >= 10) {
      setState(() => error = '10 pièces maximum');
      return;
    }
    setState(() => busy = true);
    try {
      final path = camera
          ? (await ImagePicker().pickImage(source: ImageSource.camera))?.path
          : (await FilePicker.platform.pickFiles(
              type: FileType.custom,
              allowedExtensions: ['jpg', 'jpeg', 'png', 'pdf'],
            ))?.files.single.path;
      if (path == null) return;
      final file = File(path);
      if (await file.length() > 100000000) throw const FormatException();
      final dir = await getApplicationDocumentsDirectory();
      final copy = await file.copy(
        '${dir.path}/${const Uuid().v4()}-${file.uri.pathSegments.last}',
      );
      if (mounted) change('files', [...files, copy.path]);
    } catch (_) {
      if (mounted)
        setState(
          () => error =
              'Pièce refusée. Vérifiez les autorisations et la limite de 100 Mo.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget field(Map<String, dynamic> f) {
    final String id = f['id'], type = f['type'];
    final options = fieldOptions(f, d);
    final value = d[id] ?? '';
    final selected = value
        .toString()
        .split(', ')
        .where((s) => s.isNotEmpty)
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "${f['label']}${f['required'] ? ' *' : ''}",
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 8),
        if (type == 'select')
          DropdownButtonFormField<String>(
            key: ValueKey(
              [
                id,
                if (['8', '10', '11'].contains(id)) d['9'],
                if (['10', '11'].contains(id)) d['8'],
              ].join(':'),
            ),
            isExpanded: true,
            hint: const Text('Sélectionner'),
            initialValue: d[id],
            items: options
                .map((o) => DropdownMenuItem(value: o, child: Text(o)))
                .toList(),
            validator: (v) =>
                f['required'] && v == null ? 'Sélection requise' : null,
            onChanged:
                id == '7' && d['scope'] != null && d['chooseZone'] != true
                ? null
                : (v) => change(id, v),
          )
        else if (type == 'check')
          Wrap(
            spacing: 6,
            children: [
              for (final o in options)
                FilterChip(
                  label: Text(o),
                  selected: selected.contains(o),
                  onSelected: (on) {
                    if (on) {
                      if (o == 'Aucun') selected.clear();
                      selected.remove('Aucun');
                      selected.add(o);
                    } else {
                      selected.remove(o);
                    }
                    change(id, selected.join(', '));
                  },
                ),
            ],
          )
        else if (type == 'file') ...[
          OutlinedButton.icon(
            onPressed: busy ? null : () => attach(true),
            icon: const Icon(Icons.camera_alt),
            label: const Text('Prendre une photo'),
          ),
          OutlinedButton.icon(
            onPressed: busy ? null : () => attach(false),
            icon: const Icon(Icons.attach_file),
            label: const Text('Ajouter un fichier'),
          ),
          for (final path in files)
            ListTile(
              title: Text(path.toString().split('/').last),
              trailing: IconButton(
                icon: const Icon(Icons.close),
                onPressed: () => change('files', [...files]..remove(path)),
              ),
            ),
        ] else
          TextFormField(
            initialValue: value,
            maxLines: type == 'textarea' ? 4 : 1,
            keyboardType: type == 'number'
                ? const TextInputType.numberWithOptions(decimal: true)
                : TextInputType.text,
            onChanged: (v) => change(id, v),
            validator: (v) {
              if (f['required'] && (v ?? '').trim().isEmpty)
                return 'Champ obligatoire';
              if (type == 'number' &&
                  !(double.tryParse(v!.replaceAll(',', '.'))?.isFinite ??
                      false))
                return 'Nombre attendu';
              if (type == 'date' &&
                  DateTime.tryParse(v!)?.toIso8601String().split('T').first !=
                      v)
                return 'AAAA-MM-JJ';
              if (type == 'time' &&
                  !RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(v!))
                return 'HH:mm';
              return null;
            },
          ),
        if (selected.contains('Autre'))
          TextFormField(
            initialValue: d['${id}x'],
            decoration: const InputDecoration(
              labelText: 'Préciser la valeur et son unité si applicable',
            ),
            validator: (v) =>
                (v ?? '').trim().isEmpty ? 'Précision requise' : null,
            onChanged: (v) => change('${id}x', v),
          ),
        const SizedBox(height: 18),
      ],
    );
  }

  Future<void> next() async {
    if (step < 6) {
      if (!form.currentState!.validate()) return;
      if (step == 3 && (d['15'] ?? '').isEmpty) {
        setState(() => error = 'Choisissez les conducteurs');
        return;
      }
      change('step', step + 1);
      return;
    }
    d['queued'] = true;
    final ok = await persist();
    if (ok && mounted) Navigator.pop(context);
    if (!ok) d['queued'] = false;
  }

  @override
  Widget build(BuildContext context) {
    final group = fields.where((f) => f['step'] == step).toList();
    if (step == 2 && branches.isNotEmpty && d['scope'] != null) {
      final station = group.firstWhere((f) => f['id'] == '9');
      group.remove(station);
      group.insert(group.indexWhere((f) => f['id'] == '8'), {
        ...station,
        'required': true,
      });
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(step == 6 ? 'Récapitulatif' : 'Nouvelle intervention'),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          key: ValueKey(step),
          padding: const EdgeInsets.all(18),
          child: Form(
            key: form,
            child: Column(
              key: ValueKey(step),
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (step < 6) ...[
                  Text('Étape ${step + 1} sur 6'),
                  const SizedBox(height: 10),
                  LinearProgressIndicator(value: (step + 1) / 6, minHeight: 10),
                  heading(group.first['title']),
                  ...group.map(field),
                ] else ...[
                  for (final f in fields)
                    ListTile(
                      title: Text(f['label']),
                      subtitle: Text(
                        f['id'] == '21'
                            ? files
                                  .map((p) => p.toString().split('/').last)
                                  .join(', ')
                            : [
                                d[f['id']] ?? '—',
                                d["${f['id']}x"],
                              ].whereType<String>().join(' · '),
                      ),
                    ),
                  Text(
                    d['scope'] != null
                        ? 'Envoi au serveur à la prochaine synchronisation'
                        : 'Démonstration locale • aucune transmission serveur',
                  ),
                ],
                if (error.isNotEmpty)
                  Text(error, style: const TextStyle(color: Colors.red)),
                if (d['queued'] != true) ...[
                  FilledButton(
                    onPressed: busy ? null : next,
                    child: Text(
                      step == 6
                          ? 'Confirmer la mise en attente'
                          : step == 5
                          ? 'Vérifier et transmettre'
                          : 'Suivant',
                    ),
                  ),
                  if (step > 0)
                    TextButton(
                      onPressed: busy ? null : () => change('step', step - 1),
                      child: const Text('Précédent'),
                    ),
                  TextButton(
                    onPressed: busy
                        ? null
                        : () async {
                            if (await persist() && context.mounted)
                              Navigator.pop(context);
                          },
                    child: const Text('Enregistrer le brouillon'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
