package com.mailflow.audit;

import org.springframework.stereotype.Component;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** Quelle requête est tracée, sous quel nom, avec quels champs de la réponse. */
@Component
public class AuditRegles {
    public record Regle(String action, String typeObjet, Set<String> champs) {}

    private final Map<String, Regle> regles = new HashMap<>();

    public AuditRegles() {
        // Utilisateurs et équipes
        ajouter("POST /api/utilisateurs", "UTILISATEUR_CREE", "UTILISATEUR");
        ajouter("POST /api/equipes", "EQUIPE_CREEE", "EQUIPE");
        ajouter("PATCH /api/equipes/{id}", "EQUIPE_RENOMMEE", "EQUIPE");
        ajouter("DELETE /api/equipes/{id}", "EQUIPE_SUPPRIMEE", "EQUIPE");
        ajouter("PUT /api/equipes/{id}/membres/{utilisateurId}", "EQUIPE_MEMBRE_AJOUTE", "EQUIPE");
        ajouter("DELETE /api/equipes/{id}/membres/{utilisateurId}", "EQUIPE_MEMBRE_RETIRE", "EQUIPE");
        ajouter("PATCH /api/utilisateurs/{id}", "UTILISATEUR_MODIFIE", "UTILISATEUR");
        ajouter("PUT /api/moi/mot-de-passe", "MOT_DE_PASSE_CHANGE", "UTILISATEUR");
        ajouter("POST /api/utilisateurs/{id}/mot-de-passe", "MOT_DE_PASSE_REINITIALISE", "UTILISATEUR");

        // Mails
        ajouter("POST /api/mails", "MAIL_CREE", "MAIL");
        ajouter("GET /api/mails/{id}", "MAIL_LU", "MAIL");
        ajouter("PATCH /api/mails/{id}/statut", "MAIL_STATUT_CHANGE", "MAIL");
        ajouter("PUT /api/mails/{id}/assignation", "MAIL_ASSIGNE", "MAIL");
        ajouter("POST /api/mails/{id}/prendre", "MAIL_PRIS", "MAIL");
        ajouter("DELETE /api/mails/{id}", "MAIL_SUPPRIME", "MAIL");
        ajouter("POST /api/mails/envoi", "MAIL_ENVOYE", "MAIL", "destinataires", "copie");
        ajouter("POST /api/mails/{id}/reponse", "MAIL_REPONDU", "MAIL", "destinataires", "copie");

        // Fichiers, partages, liens
        ajouter("POST /api/fichiers", "FICHIER_TELEVERSE", "FICHIER", "nom", "typeMime", "tailleOctets");
        ajouter("GET /api/fichiers/{id}/contenu", "FICHIER_TELECHARGE", "FICHIER");
        ajouter("PUT /api/fichiers/{id}/contenu", "FICHIER_REMPLACE", "FICHIER", "nom", "typeMime", "tailleOctets");
        ajouter("PATCH /api/fichiers/{id}", "FICHIER_RENOMME", "FICHIER", "nom");
        ajouter("DELETE /api/fichiers/{id}", "FICHIER_SUPPRIME", "FICHIER");
        ajouter("POST /api/fichiers/{id}/partages", "FICHIER_PARTAGE", "FICHIER");
        ajouter("DELETE /api/fichiers/{id}/partages/{partageId}", "FICHIER_PARTAGE_RETIRE", "FICHIER");
        ajouter("POST /api/mails/{mailId}/fichiers", "PIECE_JOINTE_AJOUTEE", "MAIL", "nom", "typeMime", "tailleOctets");
        ajouter("POST /api/fichiers/{id}/liens", "LIEN_CREE", "FICHIER");
        ajouter("DELETE /api/fichiers/{id}/liens/{lienId}", "LIEN_REVOQUE", "FICHIER");

        // Boîtes mail
        ajouter("POST /api/boites-mail", "BOITE_MAIL_CREEE", "BOITE_MAIL", "imapHote", "imapPort");
        ajouter("PATCH /api/boites-mail/{id}", "BOITE_MAIL_MODIFIEE", "BOITE_MAIL");
        ajouter("DELETE /api/boites-mail/{id}", "BOITE_MAIL_SUPPRIMEE", "BOITE_MAIL");
        ajouter("PUT /api/boites-mail/{id}/smtp", "BOITE_MAIL_SMTP_CONFIGURE", "BOITE_MAIL",
                "smtpHote", "smtpPort", "smtpSecurite");
        ajouter("POST /api/boites-mail/{id}/synchroniser", "BOITE_MAIL_SYNCHRONISEE", "BOITE_MAIL",
                "importes", "erreurs");
        ajouter("POST /api/boites-mail/{id}/resynchroniser", "BOITE_MAIL_RESYNCHRONISEE", "BOITE_MAIL",
                "importes", "erreurs");

        // Audit
        ajouter("GET /api/audit", "AUDIT_CONSULTE", "AUDIT");
    }

    private void ajouter(String cle, String action, String type, String... champs) {
        regles.put(cle, new Regle(action, type, Set.of(champs)));
    }

    public Optional<Regle> pour(String methode, String patron) {
        return Optional.ofNullable(regles.get(methode + " " + patron));
    }
}