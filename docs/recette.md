# Recette des interfaces

Les identifiants reprennent le cahier des maquettes. Les écrans Flutter décrits sont au stade du code source. Le mode étroit du site React permet de prévisualiser le parcours sur téléphone indépendamment de Flutter.

| Écrans | Première version | Reste à réaliser |
| --- | --- | --- |
| W01, W18, M01, M17 | Profil fictif, sortie de la démo web | Connexion institutionnelle, session et périmètre |
| W02, M02 | Accueil terrain, compteurs et derniers dossiers. Tableau de bord web filtrable sur 128 exemples | Calcul sur le périmètre autorisé, logo approuvé |
| W03, W06, W07 | Liste paginée, recherche, statut, détail, décisions locales avec motif de retour | Filtres métier dédiés, historique complet, correction, droits et exports |
| W04–05, M03–09 | Six étapes, pièces, reprise locale, récapitulatif et confirmation locale | GPS automatique, valeurs et unités structurées, extensions à valider |
| W08 | État sans fond autorisé | Carte interne et filtrage des points |
| W09–10 | Consultation de listes fictives | Gestion, affectations, tronçons et dépendances GMAO |
| W11–12 | À construire | Imports, contrôles, doublons, reprise Forms |
| W13–14 | Impression navigateur de la page courante ou de la fiche | Rapports institutionnels, visas, Excel et PDF |
| W15–17 | Journal des décisions locales web | Profils, droits, audit serveur et paramètres |
| M10–12, M16 | Dossiers locaux et consultation en attente | Réception, détail serveur, recherche, correction et PDF |
| M13–15, M18 | Brouillons et file locale, suppression confirmée sur le web | Suppression native, synchronisation, conflits, paramètres et cache des référentiels |

## Arbitrages proposés

- Pour les différences entre captures et matrice Forms, retenir les cinq natures du cahier et les seuls champs facultatifs 9, 12 et 21. Les équipements de démonstration sont indépendants. Confirmer les relations, le départ, les agents multiples et les règles de mesure avec le métier.
- Les distances et coordonnées personnalisées sont saisies en texte libre. Confirmer unités, contraintes GPS, formats de pièces et limites avec la DSI. Aucun transfert à un tiers.
- Un UUID local identifie un brouillon. Les identifiants IR visibles sont uniquement ceux des exemples. La validation administrative simulée ne certifie aucune mesure électrique.
- Le stockage local est destiné aux démonstrations sur un seul appareil et un seul onglet. Pas de chiffrement applicatif ni de gestion des écritures concurrentes. Le site nécessite une connexion pour charger ses ressources. Le client Android doit faire l’objet de tests en mode avion, avec appareil photo, redémarrage et espace disque insuffisant.

## Prochaine phase

Après validation de la charte, des rôles, des transitions et des référentiels avec les responsables et la DSI, définir le contrat REST JSON PHP et la base centrale MySQL. Prévoir contrôle des droits par ressource, idempotence, pièces privées vérifiées, traçabilité et conflits explicites. Le numéro définitif sera délivré seulement après réception complète du dossier et des pièces.
