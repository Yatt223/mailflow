# Frontend (Angular)

## Lancer

1. Backend sur le port 8090.
2. Dans `frontend` : `npm install` (la première fois) puis `npm start`.
3. Ouvrir http://localhost:4200. Le proxy `proxy.conf.json` relaie `/api` vers le backend (pas de CORS).

## Structure

- `src/app/core` : modèles, authentification, intercepteur HTTP, gardes, messages d'erreur
- `src/app/layout` : la coque (en-tête, navigation selon le rôle)
- `src/app/pages` : une page par écran, chargée à la demande

## Sécurité

- Le jeton JWT reste en mémoire (jamais dans localStorage ni sessionStorage) : un rechargement ramène à la
  connexion. Un jeton de rafraîchissement dans un cookie httpOnly viendra avec le backend.
- L'intercepteur ajoute le jeton aux appels `/api/` (sauf `/api/auth/`) et déconnecte sur un 401.
- Déconnexion automatique à l'expiration du jeton.
- Les gardes de routes (connexion, rôle) servent à l'affichage : le serveur reste l'autorité.
- Les messages d'erreur sont écrits côté frontend ; aucun détail technique n'est affiché.
- Le contenu des mails sera toujours affiché comme du texte, jamais comme du HTML.

## Boîte de réception (F2)

- `/mails` : liste paginée (20 par page), recherche, filtre par statut, « Mes mails ».
- `/mails/:id` : fiche d'un mail, pièces jointes, prise en charge, changement de statut, assignation (ADMIN, MANAGER), suppression (ADMIN).
- Les boutons suivent les règles du backend ; le serveur reste l'autorité (un refus s'affiche en message clair).
- Le corps d'un mail est affiché comme du texte (jamais en HTML).
- `Annuaire` traduit les identifiants en noms (liste des utilisateurs réservée aux ADMIN et MANAGER) et est vidé à la déconnexion.
- Les téléchargements passent par HttpClient (jeton en en-tête) puis un lien temporaire.
