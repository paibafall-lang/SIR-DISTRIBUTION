# API SIR Distribution v1

Service de développement PHP 8.4 et MySQL 8.4 pour données fictives. Les deux clients disposent d’un [espace connecté](connexion.md) distinct de la démonstration locale. La base centrale persiste dans le volume Compose et son port reste interne. Le serveur PHP de développement écoute sur le port local 8080. Définir SIR_PORT pour en choisir un autre.

## Démarrage et recette

Depuis la racine avec Docker Compose v2 et Node 22.12 ou ultérieur, définir SIR_DB_PASSWORD dans le shell depuis un gestionnaire de secrets. Pour une nouvelle base de test, on peut initialiser cette variable une seule fois avec la première ligne ci-dessous. Conserver sa valeur de façon sécurisée pour les redémarrages du même volume.

```bash
export SIR_DB_PASSWORD="$(openssl rand -hex 32)"
docker compose up -d --build --wait
node tests/api.mjs
```

Le script de recette crée des identités aléatoires et des dossiers fictifs conservés dans la base. Utiliser une instance de test dédiée. Le schéma api/schema.sql est appliqué à la création du volume uniquement. Après une modification PHP ou de la matrice mobile/fields.json, reconstruire l’image. Ne pas supprimer un volume pour faire évoluer son schéma.

## Identités provisoires

Les commandes suivantes s’utilisent dans un shell privé sans traçage. Chaque jeton est valable huit heures. Seule son empreinte est conservée. La rotation remplace immédiatement le jeton précédent et réactive le compte. Réserver les commandes d’administration aux personnes autorisées.

```bash
AGENT=$(docker compose exec -T api php api/access.php terrain01 submit SDDV)
REVIEW=$(docker compose exec -T api php api/access.php controle01 review SDDV)
AGENT=$(docker compose exec -T api php api/access.php rotate terrain01)
docker compose exec -T api php api/access.php revoke terrain01
```

Chaque requête porte l’en-tête HTTP `Authorization: Bearer <jeton>`. Le profil submit dépose, consulte et corrige ses propres dossiers dans une seule zone. Le profil review consulte et statue dans sa zone. Ces périmètres sont des hypothèses de recette. Les zones libres « Autre » restent refusées faute de rattachement approuvé.

## Contrat HTTP

Les chemins du tableau sont relatifs à `/api/v1`. Les identifiants de chemin sont les entiers MySQL retournés dans id. La liste et les dossiers comportent les réponses, le numéro, les métadonnées des pièces, le statut et la version.

| Méthode | Chemin | Comportement |
| --- | --- | --- |
| GET | /fields | Matrice versionnée de démonstration |
| GET | /interventions | 50 derniers dossiers autorisés. Passer ?before= avec le dernier id pour continuer |
| GET | /interventions/{id} | Détail avec historique des transitions en UTC |
| GET | /interventions/{id}/files/{index} | Téléchargement privé de la pièce courante, index à partir de zéro |
| POST | /interventions | Dépôt complet avec uuid, answers et sha256 |
| POST | /interventions/{id}/decision | version courante, state et comment facultatif sauf retour |
| POST | /interventions/{id}/resubmit | Remplacement complet après retour, avec version à la place de uuid |

Exemple JSON sans pièce pour un agent SDDV. Générer un UUID unique par dossier et le conserver dans la file locale.

```json
{
  "uuid": "71ae2a04-db40-4d89-a7bf-42c9ecfb01bc",
  "answers": {
    "1": "2026-01-31", "2": "09:42", "3": "Agent A",
    "4": "Autre", "4x": "Véhicule de test", "5": "Chauffeur A",
    "6": "Recherche de défaut", "7": "SDDV", "8": "F01",
    "10": "P01", "11": "P02", "13": "Néant, essai concluant",
    "14": "15,5", "15": "Aucun", "16": "Aucune, essai concluant",
    "17": "Néant, essai concluant", "18": "Essai concluant",
    "19": "Néant, essai concluant", "20": "Néant, essai concluant",
    "22": "Aucune contrainte"
  },
  "sha256": []
}
```

Les réponses sont des chaînes indexées par le numéro Forms. Les champs 9 et 12 sont facultatifs. Pour chaque choix Autre, ajouter une précision sous la clé suffixée x. Séparer les conducteurs par des virgules. Aucun est exclusif. Le champ 21 se transmet séparément.

Pour les pièces, utiliser multipart/form-data. La partie payload contient le JSON ci-dessus et sha256 contient les empreintes hexadécimales minuscules ordonnées. Envoyer les parties binaires file0 à file9 dans cet ordre. Limites de recette de dix JPEG, PNG ou PDF de 100 000 000 octets chacun. Le serveur vérifie le nombre, la taille, le type détecté et chaque empreinte. Les contenus sont découpés en blocs MySQL de 1 Mio. La transaction attribue le numéro après écriture de tous les blocs. Les anciennes révisions restent conservées pour audit. La correction doit renvoyer toutes les pièces à conserver.

Un dépôt produit HTTP 201 et l’état Transmise. Un renvoi identique du même déposant avec le même UUID retourne le dossier courant en 200. Les corrections et décisions utilisent la version pour éviter les écrasements. En cas de conflit 409, conserver la copie locale et relire le détail avant toute décision. Les autres erreurs principales sont 401 pour un jeton invalide, 403 pour une action interdite, 404 pour une ressource absente ou hors périmètre et 422 pour une saisie invalide.

Le responsable passe de Transmise à En validation, puis à Validée et enfin à Archivée. Depuis Transmise ou En validation, il peut demander une correction avec un motif. Le déposant peut alors soumettre une nouvelle version. Exemple de première décision avec `{"version":1,"state":"En validation"}`. La validation administrative ne certifie aucune mesure électrique.

## Avant exploitation

Faire confirmer la matrice des droits, les référentiels GMAO, les règles métier, les formats et la rétention des pièces. Prévoir l’authentification institutionnelle, HTTPS, un serveur applicatif de production, le filtrage des volumes avant traitement PHP, l’analyse antivirus, les droits SQL minimaux, le journal des consultations, les migrations et sauvegardes. Le contrôle de type de fichier ne garantit pas l’innocuité du contenu. Tester la charge, les transferts interrompus et la concurrence sur l’infrastructure cible.
