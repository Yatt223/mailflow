# Journal d'audit

Consultation : `GET /api/audit` (ADMIN, AUDITEUR). Filtres : `action`, `utilisateurId`, `typeObjet`,
`objetId`, `du`, `au` (dates ISO, ex. 2026-11-25T00:00:00Z), `page`, `size` (max 200).
Le journal est limité à l'organisation de l'utilisateur. Chaque consultation est elle-même journalisée.

## Ce qui est tracé
Connexions : CONNEXION, CONNEXION_ECHEC (compte connu), ORGANISATION_CREEE
Utilisateurs : UTILISATEUR_CREE
Équipes : EQUIPE_CREEE, EQUIPE_RENOMMEE, EQUIPE_SUPPRIMEE, EQUIPE_MEMBRE_AJOUTE, EQUIPE_MEMBRE_RETIRE
Mails : MAIL_CREE, MAIL_LU, MAIL_STATUT_CHANGE, MAIL_ASSIGNE, MAIL_PRIS, MAIL_SUPPRIME,
MAIL_ENVOYE et MAIL_REPONDU (avec destinataires)
Fichiers : FICHIER_TELEVERSE, FICHIER_TELECHARGE, FICHIER_REMPLACE, FICHIER_RENOMME, FICHIER_SUPPRIME,
FICHIER_PARTAGE, FICHIER_PARTAGE_RETIRE, PIECE_JOINTE_AJOUTEE
Liens : LIEN_CREE, LIEN_REVOQUE, LIEN_UTILISE (accès public, sans utilisateur)
Boîtes mail : BOITE_MAIL_CREEE, BOITE_MAIL_MODIFIEE, BOITE_MAIL_SUPPRIMEE, BOITE_MAIL_SMTP_CONFIGURE,
BOITE_MAIL_SYNCHRONISEE, BOITE_MAIL_RESYNCHRONISEE, BOITE_MAIL_IMPORT (relève automatique)
Refus : ACCES_REFUSE (URL, rôle ou droit insuffisant ; champ `tentative` ou `chemin`)
Échecs d'envoi ou de synchronisation (429, 502) : <ACTION>_ECHEC
Consultation : AUDIT_CONSULTE

## Contenu d'une ligne
Utilisateur, organisation, action, type et id de l'objet, date, et `details` : adresse IP et quelques
champs non sensibles (statut, droit, rôle, expiration, nom de fichier, destinataires d'un envoi).
Jamais de mot de passe, de jeton de lien, de corps de requête ni de contenu de mail.

## Ajouter un endpoint
Toute requête POST, PUT, PATCH ou DELETE doit avoir une ligne dans `AuditRegles`. Sinon le serveur
écrit « Aucune règle d'audit pour ... » dans ses logs.

## Immuabilité
Des déclencheurs PostgreSQL refusent tout UPDATE, DELETE et TRUNCATE sur `journal_audit`.