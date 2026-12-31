# SIR Distribution sur Wamp

Le site React se trouve sous /SIR-DISTRIBUTION/ et utilise son adaptateur /SIR-DISTRIBUTION/api/v1/. La console sous /SIR-API/ et les routes /SIR-API/v1/ fonctionnent sans React. Ces deux entrées utilisent le même cœur PHP privé, les mêmes identités et la même base MySQL. Les listes de démonstration du navigateur restent séparées des champs validés par le serveur.

## Tester depuis ce PC

Ouvrir http://localhost/SIR-API/ ou appeler GET http://localhost/SIR-API/v1/health sans jeton. Pour un accès terrain de test, lancer deploy/Acces-SIR.cmd depuis Windows. Il crée ou renouvelle un jeton de huit heures. Ne jamais le publier. Pour un autre compte, utiliser la commande access.php décrite dans api.md. Dans Postman utiliser Bearer Token. Dans la console coller uniquement le jeton. Essayer GET me, fields puis interventions. Voir api.md pour les écritures, les pièces jointes et les erreurs. Utiliser des données fictives uniquement.

## Android

Sur ce poste, connecter un seul appareil Android de développement autorisé puis lancer mobile/wamp-usb.cmd. La commande active la redirection USB du port 18080 de l’appareil vers le port 80 du PC et lance Flutter en mode debug. Elle retire cette redirection après exécution. En cas d’interruption, utiliser adb reverse --remove tcp:18080. Le dossier Android est généré localement, hors Git. La configuration HTTP de test est limitée à 127.0.0.1 dans le manifeste debug.

Pour un serveur indépendant sur un réseau approuvé, installer un service HTTPS et compiler avec --dart-define=SIR_API=https://serveur.example/SIR-API/v1. Le serveur Wamp est limité à la boucle locale. Ne pas exposer directement son répertoire sur Internet.

## Redéploiement

Copier le contenu de deploy/rest y compris .htaccess dans C:/wamp64/www/SIR-API. Conserver le cœur PHP et mysql.php dans le dossier privé. Le build web local utilise VITE_REST_CONSOLE=/SIR-API/ pour le lien Administration et la redirection de #api. #connexion reste dédié au site web.

Pour régénérer les adaptations après création du projet hôte avec mobile/prepare-android.sh, lancer node deploy/prepare-wamp-android.cjs depuis la racine. La compilation de file_picker utilise au minimum le SDK 36.
