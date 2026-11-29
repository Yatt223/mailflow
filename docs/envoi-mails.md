# Envoi et réponse

## Configuration (ADMIN)
PUT /api/boites-mail/{id}/smtp : `smtpHote`, `smtpPort` (465 SSL ou 587 STARTTLS), `smtpSecurite`.
Mêmes identifiants que l'IMAP. La connexion est testée avant l'enregistrement.

## Envoyer (ADMIN, MANAGER, AGENT)
POST /api/mails/envoi : `boiteMailId`, `destinataires`, `copie`, `objet`, `corps`, `fichierIds`.
POST /api/mails/{id}/reponse : `corps`, `repondreATous`, `fichierIds`, `boiteMailId` (facultatif).

- L'expéditeur est toujours l'adresse de la boîte.
- Texte uniquement. 50 destinataires, 10 pièces jointes, 20 Mo maximum.
- Les pièces jointes sont des fichiers MailFlow que l'utilisateur peut lire.
- Limite : 100 envois par heure et par organisation (`mailflow.mail.envois-max-par-heure`), sinon 429.
- Le mail envoyé est enregistré en SORTANT (statut TRAITE), assigné à l'expéditeur, avec une copie des pièces jointes.
- Si l'envoi échoue : 502 et rien n'est enregistré.
- Une réponse met le mail d'origine en EN_COURS et l'assigne à l'expéditeur s'il était libre.