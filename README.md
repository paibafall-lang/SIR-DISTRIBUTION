# SIR Distribution

[Reprendre le projet dans une nouvelle conversation ChatGPT ou Codex](REPRISE.md)

La version 0.3.0 relie les interventions mobiles au tableau de bord LWS et synchronise les référentiels vers Android. Le guide de reprise décrit le fonctionnement actuel. Les sections historiques ci-dessous décrivent également les environnements locaux de démonstration et de test.

## Web

Avec Node.js 22.12+ (testé sous Node 24), depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
npm ci
npm run dev
```

Ouvrir l’adresse locale affichée par Vite. Le tableau de bord s’affiche sur ordinateur et l’accueil terrain à 850 px ou moins. Utiliser localhost ou HTTPS pour les UUID. Pour la recette, démarrer une intervention, compléter deux étapes, recharger et reprendre dans Interventions puis Brouillons. La confirmation finale place le dossier dans Synchronisation. La cloche ouvre les dossiers fictifs à valider. Les données de démonstration restent dans IndexedDB sur ce navigateur même après fermeture de la session. Pour repartir de zéro, effacer les données du site dans un profil de test dédié.

```sh
npm test
npm run build
npm run preview
```

Dans un second terminal sous Linux avec Playwright Python et Chromium installé dans /usr/bin, lancer le parcours de recette.

```sh
URL=http://localhost:4173 python tests/ui.py
```

## Mobile Android

Prévoir Flutter 3.44 ou ultérieur incluant Dart 3.12, le SDK Android et un émulateur ou appareil. Le script génère le projet hôte Android de développement avec le modèle du SDK local. Son identifiant provisoire est réservé aux essais.

```sh
cd mobile
bash prepare-android.sh
flutter analyze
flutter test
flutter run
```

La base SQLite et les copies locales de pièces servent à la saisie hors connexion. Désinstaller l’application de test pour supprimer les brouillons et fichiers locaux. La génération Android, les plugins et les tests Flutter restent à vérifier sur une machine équipée.

Voir [l’inventaire et les décisions à valider](docs/recette.md). La matrice des 22 questions est commune aux deux clients dans [mobile/fields.json](mobile/fields.json).
