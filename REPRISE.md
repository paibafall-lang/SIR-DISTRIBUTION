# Reprendre SIR Distribution

## Démarrage dans une nouvelle conversation

Ouvrir le dépôt GitHub [paibafall-lang/SIR-DISTRIBUTION](https://github.com/paibafall-lang/SIR-DISTRIBUTION) sur la branche main. Si l’environnement n’a pas accès à GitHub, fournir une archive récente des sources sans données privées. Copier ce message dans la nouvelle conversation.

> Reprends SIR Distribution (SIRDD) depuis la dernière version de main. Lis REPRISE.md, vérifie l’état Git et les fichiers présents, puis résume les composants concernés par ma demande. Conserve les données et les droits existants. Teste avec des comptes fictifs. Ne mets aucun secret ni export métier dans Git. Voici ma demande…

Le dépôt transporte le code, les tests et la documentation. Chaque session a ses propres autorisations. Vérifier l’accès au dépôt avant de pousser. La signature Android et la publication sur le serveur nécessitent les accès privés du propriétaire. La continuité du projet ne dépend pas de la présence d’un ancien historique de conversation.

## Architecture et état de la synchronisation

Depuis la version 0.3.0, la plateforme LWS lit les dossiers mobiles côté serveur. Le site de développement et la démo sont isolés. Les fiches enregistrées dans IndexedDB sur le navigateur restent locales. Les pièces jointes mobiles sont téléchargées uniquement après vérification de la session et du périmètre. La réinitialisation du navigateur ne supprime pas les dossiers mobiles.

- La session web et les vérifications de droits passent par gestion/private/service.php. Les administrateurs et les titulaires des droits Interventions et Validation voient les dossiers à contrôler. Les autres titulaires du droit Interventions voient les leurs.
- gestion/private/sync.php gère la consultation, les fichiers, les décisions et la publication des listes. src/MobileSync.ts alimente le tableau de bord, les rapports et le formulaire. Le filtre Toutes les périodes permet de voir les dossiers antérieurs au mois courant.
- La passerelle deploy/lws/index.php, deploy/lws/mobile.php et api/public/index.php assurent la connexion et les opérations mobiles. La route authentifiée GET /SIR-API/v1/catalog lit les listes et le réseau avec gestion/private/catalog.php. Conserver le format de /fields pour les anciens clients.
- Dans Paramétrage, utiliser Publier mes listes locales pour transférer les anciennes personnalisations du navigateur. Vérifier les valeurs avant de confirmer. Les modifications suivantes sont publiées depuis la plateforme en ligne. Les fiches de gestion des équipes sont lues sur le serveur.
- Dans Flutter, mobile/lib/connected.dart gère les échanges et la file par compte. mobile/lib/main.dart gère SQLite, la saisie et les choix sous-station, feeder et postes. Les références sont mises en cache par compte. Les brouillons ne sont pas transmis tant que la saisie n’est pas terminée. Le mode déconnecté suspend les échanges. Repasser en mode connecté et utiliser Actualiser et synchroniser.
- Pour une mise à jour, installer par-dessus la version existante et conserver la même signature. Ne pas vider les données de l’application si des dossiers attendent encore leur envoi.

## Vérifications reproductibles

Depuis la racine, avec Node.js et npm, PHP avec PDO SQLite, puis Flutter et le SDK Android installés.

~~~sh
npm ci
npm test
npm run build:lws
node gestion/build.cjs
node deploy/lws/package.cjs
node tests/mobile-lws.cjs
node tests/gestion.mjs
cd mobile
flutter pub get
flutter analyze
flutter test
~~~

Les deux tests Node de gestion et de synchronisation utilisent un serveur local isolé et Edge via Playwright. Adapter les chemins PHP et Playwright du poste de développement si nécessaire. Ils doivent tourner avec des fichiers de test vierges. Ne jamais utiliser une copie de la production comme fixture. Le test de synchronisation couvre connexion, droits, publication de listes, téléversement, nouvel envoi sans doublon, consultation web, téléchargement et retour pour correction.

## Publication

Avant toute publication, comparer les versions en ligne et sauvegarder les fichiers remplacés en dehors de Git. Les bases SQLite privées, les configurations et les référentiels de production ne sont pas des artefacts de compilation. Ne pas remplacer les répertoires privés en bloc. Le service lié aux comptes du site a besoin des fichiers partagés de gestion/private. Les données de développement MySQL et celles du serveur LWS sont distinctes.

La version Android est définie dans mobile/pubspec.yaml. Conserver l’identifiant du paquet et la clé existante, régénérer les extensions Flutter avant la compilation et incrémenter le code de version. Vérifier l’installation en mise à jour, le démarrage à froid et le téléchargement HTTPS avant de changer le lien dans src/Teams.tsx. Vérifier la santé du service et le refus des requêtes anonymes. Compléter ce guide à chaque changement de fonctionnement.
