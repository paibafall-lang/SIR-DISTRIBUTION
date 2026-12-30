# Recette sur hébergement Apache

Utiliser un sous-domaine réservé aux essais avec HTTPS obligatoire, PHP 8.4, PDO MySQL, fileinfo, mod_rewrite et MySQL 8.4. Vérifier les limites de téléversement. Désactiver display_errors. Utiliser uniquement des données fictives.

1. Exécuter `bash deploy/package.sh` depuis le dépôt pour créer `artifacts/SIR-recette.zip`. Décompresser dans un dossier neuf hors de toute racine publique. Seul le dossier www doit être accessible par le Web. Conserver private à côté de www, hors de tout site. Ne jamais publier le ZIP.
2. Dans une base de test vide et dédiée, importer private/base-neuve.sql. Ne pas appliquer à une base existante. Accorder au compte applicatif uniquement les droits de lecture et modification des données sur cette base.
3. Créer private/mysql.php avec des droits restreints. Le fichier doit retourner un tableau PHP avec les clés host, name, user, password. Renseigner localement les valeurs de l’hébergeur. Utiliser une connexion MySQL interne de confiance.
4. Vérifier que /api/v1/me renvoie HTTP 401 sans jeton et que /private/mysql.php est inaccessible. Créer les accès de test depuis le terminal privé avec `php private/api/access.php terrain01 submit SDDV`. Utiliser la rubrique Connexion API. Révoquer avec `php private/api/access.php revoke terrain01`.
5. Tester les habilitations, les pièces et la reprise hors ligne avant ouverture. Les jetons de recette ne remplacent pas le fournisseur d’identité institutionnel.
