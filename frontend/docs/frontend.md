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
