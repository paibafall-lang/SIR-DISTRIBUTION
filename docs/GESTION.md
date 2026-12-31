# Gestion SIRDD

Le tableau de bord ouvre gestion/ et récupère le profil local par SESSION. Les actions PHP côté serveur contrôlent le compte, son état, la session et les droits de chaque module. Les sessions expirent après 30 minutes d’inactivité. Les comptes et les droits sont indépendants sur chaque installation.

## Activation

Utiliser le lanceur d’activation privé depuis le poste de déploiement. Le premier administrateur choisit son identifiant et son mot de passe. Après cette création, ACTIVATE est refusé. Conserver le lanceur hors du site. Les nouveaux comptes se créent dans Utilisateurs et droits. Attribuer explicitement les fonctionnalités à chaque utilisateur. Définir les types et les prix dans Tarifs des essais avant de saisir des lignes de facture.

## Compilation et exploitation

Depuis la racine, exécuter node gestion/build.cjs puis node tests/gestion.mjs et npm run build:lws. Le module compilé se trouve dans artifacts/gestion et le tableau de bord dans artifacts/web-lws. Déployer le module dans gestion/ en préservant les données privées. Ne jamais remplacer le fichier de configuration ni la base SQLite lors des mises à jour. Sauvegarder la base de façon cohérente et conserver avec elle la clé de chiffrement des canaux dans un emplacement protégé. Contrôler que gestion/private/ est inaccessible depuis le Web avant installation.

Les paramètres SMTP et SMS sont enregistrés sans émission de messages. Les impressions restent des épreuves. Les interventions en démonstration restent dans le navigateur. Le service REST mobile possède sa propre authentification.
## Droits web SIRDD du 30 décembre 2026

Dans Administration → Utilisateurs et droits, créer une fonctionnalité sous une procédure active en choisissant sa page, puis attribuer le droit au compte. Aucun droit existant n’est réaffecté. L’accueil et le profil restent accessibles. Pour les comptes ordinaires, Interventions inclut brouillons et file locale. Validation et Réinitialisation exigent aussi Interventions. Cartographie et Rapports donnent accès à la consultation des fiches hors brouillons et file locale, Rapports inclut le CSV. Paramétrage et Équipes sont indépendants. Les administrateurs gardent ces modules natifs. Les trois modules d’essais restent soumis à attribution.

Les droits sont recalculés en PHP. Un changement impose une reconnexion au contrôle suivant (retour au premier plan ou 30 secondes). La visibilité des actions sur les interventions locales est contrôlée par React, sans protection contre un accès direct au stockage du navigateur. Les droits mobiles restent indépendants.

Administration propose trois raccourcis pour créer une procédure, créer une fonctionnalité et attribuer des droits. La dernière procédure créée est présélectionnée dans le même écran. La liste des droits disponibles est actualisée après création.

## Wamp local, 30 décembre 2026

Sur ce poste, le schéma MySQL senedisphp héberge trois ensembles indépendants. Les tables historiques appartiennent à Senedis. SIRDD utilise sirdd_web_ pour la gestion et sirdd_api_ pour le REST. Les identités, droits et journaux ne sont pas partagés. Les interventions du navigateur restent dans IndexedDB.

La présence de gestion/private/storage.php sélectionne MySQL. Conserver ce fichier local et les configurations privées web-storage.php et api-storage.php hors des livrables. Sans ces fichiers, la gestion utilise SQLite et le REST utilise sa configuration historique. Ne pas utiliser import-mesures.php sur la copie SQLite historique pour alimenter la gestion active.

Test isolé sur ce poste après compilation des artefacts avec php deploy/merge-wamp.php test. Le mode install est réservé à la première migration sur une destination vierge de tables SIRDD, services au repos. Ne pas le rejouer. Les sources historiques ne sont plus synchronisées. Pour revenir en arrière, suspendre les écritures, sauvegarder et réconcilier les changements depuis la migration avant de restaurer les scripts et les connexions antérieures. Sauvegarde applicative locale avant bascule dans le dossier privé before-merge-20261230225244.

## Import métier local

Le script deploy/import-senedis.php effectue un chargement initial uniquement, avec refus des cibles déjà remplies. Il sépare les numéros de transformateurs ambigus dans mesures_a_verifier (consultation seule), conserve les références historiques des contrôles sans bulletin et copie les colonnes métier compatibles. Les tables sirdd_web_fabricant, sirdd_web_transformateurs_mesures_espace et sirdd_web_bulletinessai_source sont des copies complémentaires en lecture seule pour la connexion web. Aucune synchronisation automatique, aucun transfert des comptes ou des droits.

## Publication web LWS du 30 décembre 2026

Gestion en SQLite sur LWS. Copie initiale des tables métier MySQL de Wamp avec conservation des identités et paramètres du site. Les référentiels complémentaires restent en base. Sauvegarde locale privée dans le répertoire de publication 20261230-01 sous SIR-Distribution dans LocalAppData. Ne pas republier la copie initiale sur la base active. Pour les prochaines publications, préserver gestion/private et réconcilier les modifications en cas de nouvel import. Pas de synchronisation automatique, de transfert IndexedDB ou de changement du serveur mobile.

## Service mobile LWS du 31 décembre 2026

L’APK Android 0.2.0 utilise le service HTTPS /SIR-API/v1. La passerelle deploy/lws/index.php sélectionne le gestionnaire deploy/lws/mobile.php. Les comptes proviennent de la table utilisateurs du site, en lecture seule. Le dépôt est réservé aux administrateurs et aux comptes actifs avec le droit Interventions. Chaque compte consulte ses propres dossiers. Les anciens jetons manuels ne donnent plus accès à cette passerelle. Le service Wamp historique conserve son propre mode de fonctionnement.

La première authentification exige Internet. Une session dure sept jours. Après expiration ou déconnexion, reconnecter le même compte pour retrouver les brouillons. Le mode déconnecté suspend les envois. Les brouillons et la dernière liste reçue sont conservés dans SQLite sur le téléphone. Les pièces jointes restent dans les fichiers de l’application. La reprise du mode connecté lance la synchronisation. Les changements de droits sont appliqués au prochain accès au serveur.

Préserver SIR-API/private/mobile.sqlite et gestion/private/sirdd.sqlite lors des mises à jour. Les interventions mobiles et les interventions locales du navigateur sont distinctes. Pour les essais isolés après construction du paquet avec node deploy/lws/package.cjs, utiliser node tests/mobile-lws.cjs sur le poste de développement. Aucun compte de production nécessaire.

## Correctif Android 0.2.1

La version 0.2.0 échouait avant la première image car le code de liaison des extensions Android manquait. Le script deploy/lws/build.ps1 régénère ce code et vérifie la présence de SQLite avant compilation. À chaque publication, installer la version signée sur un émulateur en mise à jour, vérifier visuellement le formulaire et contrôler les journaux de démarrage. Installer la 0.2.1 directement sur la 0.2.0 pour conserver les données.

## Équipes et véhicules

Les fiches des chauffeurs, véhicules et agents se gèrent avec le droit Equipes. Les utilisateurs ayant Interventions peuvent lire les choix du formulaire web. Les valeurs enregistrées dans les rapports restent historiques. Les listes embarquées servent de repli tant que la catégorie est vide. Les tables sont créées au premier accès sur SQLite par gestion/private/equipes.sql. Sur Wamp elles portent le préfixe sirdd_web_. Les environnements sont indépendants. Les choix de l’APK 0.2.1 restent embarqués. Le lien vers cette version publique figure dans le menu et le profil après connexion.
