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

## Rédiger et répondre (F3)

- `/mails/nouveau` : nouveau mail (ADMIN, MANAGER, AGENT). Boîte d'envoi, À, Cc, objet, message, pièces jointes.
- Fiche d'un mail : « Répondre » et « Répondre à tous ». Le serveur construit les destinataires et l'objet.
- Les fichiers sont déposés un par un (`POST /api/fichiers`) puis rattachés à l'envoi. Une nouvelle tentative
  après un échec ne redépose pas les fichiers déjà envoyés.
- L'expéditeur est toujours l'adresse de la boîte choisie : il n'est jamais saisi.
- La liste des boîtes d'envoi vient de `GET /api/boites-mail/expedition` (sans hôtes ni identifiants).
- Messages d'erreur dédiés : limite d'envois (429), serveur de messagerie refusant le mail (502), fichier refusé.

## Fichiers et partage (F4)

- `/fichiers` : « Mes fichiers » et « Partagés avec moi », dépôt multiple (types et 25 Mo vérifiés avant l'envoi).
- `/fichiers/:id` : téléchargement ; renommage et remplacement (droit Modification) ; suppression, partages et liens (propriétaire).
- Un partage vise un utilisateur ou une équipe, en Lecture ou en Modification, avec une expiration facultative.
  Un auditeur reste en lecture seule.
- Un lien de téléchargement dure 7 jours au maximum et peut être limité en nombre de téléchargements.
  Il n'est affiché qu'à sa création (le serveur n'en garde que l'empreinte).
- `/lien/:jeton` est une page publique : le téléchargement ne part qu'au clic, jamais au chargement de la page.
- `GET /api/annuaire` fournit les noms des collègues à tous les rôles (sans email).

## Administration (F5)

- `/admin` : onglets selon le rôle. Utilisateurs, Équipes, Boîtes mail (ADMIN, MANAGER) ; Audit (ADMIN, AUDITEUR).
- Utilisateurs : création (mot de passe initial généré dans le navigateur, affiché une seule fois), changement de rôle,
  désactivation. On ne peut ni changer son propre rôle ni se désactiver, et il reste toujours un administrateur actif.
  Une session déjà ouverte reste valable jusqu'à l'expiration du jeton (60 minutes).
- Équipes : création, renommage, membres (ADMIN, MANAGER) ; suppression réservée à l'ADMIN.
- Boîtes mail : état et relève à la demande ; l'ADMIN configure l'IMAP, le SMTP (testés avant enregistrement),
  le mot de passe (jamais affiché), l'activation et la suppression.
- Audit : filtres action, type, utilisateur, objet, dates ; entrées en rouge pour les refus et les échecs.
## Compte et sécurité de la session (F6)
- Jeton d'accès (10 min) en mémoire ; jeton de rafraîchissement dans un cookie httpOnly (`mailflow_rt`,
  SameSite=Strict, Path=/api/auth, Secure en production). Un rechargement de page rouvre la session.
- Sur un 401, l'application rafraîchit en silence et rejoue la requête une fois. Si le rafraîchissement échoue :
  retour à la connexion.
- Session : 30 min d'inactivité, 12 h au plus. Fermer le navigateur la termine.
- Rotation du jeton à chaque rafraîchissement ; un jeton rejoué ferme toute la session (vol présumé).
- Un compte désactivé ou une session révoquée est refusé dès l'appel suivant (état vérifié côté serveur).
- Changement de mot de passe : ferme les autres sessions. Réinitialisation par l'administrateur : mot de passe
  temporaire, changement obligatoire à la connexion suivante (rien d'autre n'est accessible avant).
- 5 échecs en 15 minutes bloquent la connexion (par IP et compte) et le changement de mot de passe.
- Dev : `mailflow.session.cookie-secure=false` (local uniquement). En production : HTTPS et `true`.