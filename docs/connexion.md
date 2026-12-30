# Connexion et reprise de synchronisation

Utiliser exclusivement des données de recette et un appareil de test dédié. La démo reste disponible sans compte. Ses dossiers ne sont jamais placés dans la file connectée.

## Mise à jour

Préparer SIR_DB_PASSWORD comme indiqué dans [le contrat de l’API](api.md). Sur un volume existant de la version 55e5870, appliquer la migration additive et rejouable avant le redémarrage du serveur. Les volumes neufs la chargent automatiquement.

```bash
docker compose up -d --wait db
docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -usir sir' < api/002_permissions.sql
docker compose up -d --build --wait
node tests/api.mjs
```

Créer deux comptes de recette avec la commande access.php documentée dans le contrat. Utiliser un nom distinct par identité et conserver les jetons de huit heures dans un gestionnaire de secrets. Ne jamais les placer dans une URL ou une variable VITE_.

## Habilitations

GET /api/v1/me renvoie id, name, zone, capability, expires_at en UTC et permissions. Le serveur applique le périmètre et les restrictions à chaque requête. Les comptes submit restent limités à leurs propres dossiers. Les comptes review accèdent aux dossiers de leur zone. Le tableau indique les opérations initialement accordées.

| Profil | Opérations |
|---|---|
| submit | read, files, submit, resubmit |
| review | read, files, review, return, validate, archive |

La commande deny retire une opération à un compte. La commande allow restaure uniquement les opérations prévues par le profil. Retirer read suspend toutes les opérations métier. Retirer files bloque le téléchargement, y compris la récupération de pièces pour correction. Le compte reste autorisé à voir les métadonnées. Exemple pour un responsable existant.

```bash
docker compose exec -T api php api/access.php deny controle01 validate
docker compose exec -T api php api/access.php allow controle01 validate
```

La déconnexion efface la session du client. La révocation serveur se fait avec revoke. Les restrictions modifiées ne sont découvertes hors connexion qu’au retour du réseau. Les fichiers déjà copiés sur l’appareil subsistent. Le jeton de recette ne remplace pas la future authentification institutionnelle.

## Web

Compiler puis lancer la prévisualisation Vite. Cliquer sur Connexion API ou ouvrir /#api. Le proxy Vite utilise SIR_PORT, par défaut 8080. En déploiement, servir le site et /api/v1 sous la même origine HTTPS. Le service worker de la version compilée conserve uniquement la page et ses ressources statiques. Les requêtes d’API et les pièces ne sont jamais mises dans ce cache.

Après la première connexion en ligne, garder l’onglet ouvert. Le jeton est dans sessionStorage et les saisies dans IndexedDB sous une clé par compte et zone. Le rechargement hors ligne est possible après activation du service worker. La fermeture de l’onglet peut nécessiter une nouvelle connexion en ligne. Utiliser un seul onglet par compte. Le bouton Actualiser relance la synchronisation.

```bash
npm run build
npm run preview -- --port 4180 --strictPort
# Dans un autre terminal avec les mêmes variables Compose
python tests/connected.py
URL=http://localhost:4180 python tests/ui.py
```

## Flutter

Configurer SIR_API à la compilation avec la racine HTTPS approuvée incluant /api/v1, sans barre finale. Le port PHP local est réservé au développement. Le téléphone doit pouvoir joindre une passerelle HTTPS avec une chaîne de confiance valide.

```bash
cd mobile
bash prepare-android.sh
flutter run --dart-define="SIR_API=${SIR_API:?Adresse HTTPS de recette requise}"
```

Ouvrir API dans la barre de l’accueil. Le client conserve le jeton dans le stockage sécurisé de la plateforme et les saisies dans une table SQLite séparée par serveur, compte et zone. L’écran connecté propose la saisie terrain, la file et la lecture des dossiers. Les décisions du responsable se prennent sur le web.

## Limites de la recette

Les deux clients vérifient la version et les choix du formulaire avant envoi. Une matrice différente demande une mise à jour du client. La synchronisation s’exécute dans l’espace connecté actif, à son ouverture, après confirmation, sur retour réseau ou à la demande. Elle ne tourne pas en arrière-plan après fermeture. Chaque envoi reprend le même UUID ou la version de correction et renvoie les pièces complètes. Seule la confirmation avec numéro et UUID correspondant retire la saisie de la file. Les conflits 409 conservent la copie locale et interrompent les renvois automatiques. Comparer avec la version serveur avant de décider de la suite. Aucune fusion automatique.

Avant production, valider les habilitations avec la DSI, chiffrer les caches métier et mettre en place leur purge, contrôler les appareils partagés, tester les volumes importants, les changements de compte et les interruptions sur téléphone physique. Les cartes, l’import GMAO, l’administration graphique et la connexion LDAPS restent à développer.

## Test du transport Flutter

Dans un conteneur de recette Flutter 3.44 dédié, avec accès à pub.dev et relié au réseau Compose où le service PHP s’appelle api, exécuter depuis la racine du dépôt sur l’hôte la commande suivante en adaptant le nom du conteneur.

```bash
bash tests/flutter-compose.sh sir-flutter
```

Le script copie le projet dans /code du conteneur, analyse le client et exécute quatre tests. Il crée un compte temporaire et le révoque en sortie. Seul le transport de test utilise HTTP sur le réseau interne Docker. Le test vérifie la réception d’une pièce, le renvoi du même UUID et le conflit en cas de modification. Hors de ce contexte, flutter test ignore le test serveur si SIR_TEST_TOKEN est absent.
