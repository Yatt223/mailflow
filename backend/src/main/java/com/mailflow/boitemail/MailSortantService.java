package com.mailflow.boitemail;

import com.mailflow.auth.Acteur;
import com.mailflow.fichier.FichierService;
import com.mailflow.mail.Mail;
import com.mailflow.mail.MailRepository;
import com.mailflow.mail.MailService;
import com.mailflow.mail.StatutMail;
import jakarta.activation.DataHandler;
import jakarta.mail.*;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import jakarta.mail.util.ByteArrayDataSource;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.io.InputStream;
import java.io.UnsupportedEncodingException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class MailSortantService {
    private static final int MAX_DESTINATAIRES = 50;
    private static final int MAX_PIECES = 10;
    private static final long TAILLE_MAX_PIECES = 20L * 1024 * 1024;

    private final BoiteMailRepository boites;
    private final MailRepository mails;
    private final MailService mailService;
    private final FichierService fichierService;
    private final ConnexionsSmtp connexions;
    private final ChiffrementSecrets chiffrement;

    @Value("${mailflow.mail.envois-max-par-heure:100}")
    private int envoisMaxParHeure;

    private record PieceEnvoi(String nom, String typeMime, byte[] contenu) {}

    @Transactional
    public Mail envoyer(Acteur a, UUID boiteId, List<String> to, List<String> cc,
                        String objet, String corps, List<UUID> fichierIds) {
        return emettre(a, boiteId, to, cc, objet, corps, fichierIds, null);
    }

    @Transactional
    public Mail repondre(Acteur a, UUID mailId, UUID boiteIdFacultative, boolean tous,
                         String corps, List<UUID> fichierIds) {
        Mail origine = mailService.lire(a, mailId); // 404 si le mail n'est pas visible par cet utilisateur
        UUID boiteId = boiteIdFacultative != null ? boiteIdFacultative : origine.getBoiteMailId();
        if (boiteId == null) {
            throw erreur(HttpStatus.BAD_REQUEST, "Précisez la boîte d'envoi (boiteMailId)");
        }
        BoiteMail b = boite(a, boiteId);

        List<String> to = "SORTANT".equals(origine.getDirection())
                ? separer(origine.getDestinataires()) : List.of(origine.getExpediteur());
        List<String> cc = new ArrayList<>();
        if (tous) {
            List<String> autres = new ArrayList<>(separer(origine.getDestinataires()));
            autres.addAll(separer(origine.getCopie()));
            for (String s : autres) {
                if (!s.equalsIgnoreCase(b.getAdresse()) && !contient(to, s) && !contient(cc, s)) cc.add(s);
            }
        }
        String o = origine.getObjet();
        String objet = o.regionMatches(true, 0, "re:", 0, 3) ? o : "Re: " + o;

        Mail envoye = emettre(a, boiteId, to, cc, objet, corps, fichierIds, origine);
        if (origine.getAssigneA() == null) origine.setAssigneA(a.id());
        if (origine.getStatut() == StatutMail.NOUVEAU) origine.setStatut(StatutMail.EN_COURS);
        return envoye;
    }

    private Mail emettre(Acteur a, UUID boiteId, List<String> to, List<String> cc, String objet,
                         String corps, List<UUID> fichierIds, Mail origine) {
        BoiteMail b = boite(a, boiteId);
        if (!b.isActif()) throw erreur(HttpStatus.BAD_REQUEST, "Cette boîte est désactivée");
        if (b.getSmtpHote() == null || b.getSmtpPort() == null || b.getSmtpSecurite() == null) {
            throw erreur(HttpStatus.BAD_REQUEST, "L'envoi n'est pas configuré pour cette boîte");
        }
        long recents = mails.countByOrganisationIdAndDirectionAndCreeLeAfter(
                a.organisationId(), "SORTANT", Instant.now().minus(Duration.ofHours(1)));
        if (recents >= envoisMaxParHeure) {
            throw erreur(HttpStatus.TOO_MANY_REQUESTS, "Limite d'envois atteinte, réessayez plus tard");
        }

        InternetAddress[] dest = adresses(to);
        InternetAddress[] copie = adresses(cc);
        if (dest.length == 0) throw erreur(HttpStatus.BAD_REQUEST, "Aucun destinataire");
        if (dest.length + copie.length > MAX_DESTINATAIRES) {
            throw erreur(HttpStatus.BAD_REQUEST, "Trop de destinataires (50 maximum)");
        }
        List<PieceEnvoi> pieces = chargerPieces(a, fichierIds);
        String sujet = nettoyer(objet);
        if (sujet.isBlank()) throw erreur(HttpStatus.BAD_REQUEST, "L'objet est obligatoire");
        if (sujet.length() > 500) sujet = sujet.substring(0, 500);
        String texte = corps.replace("\u0000", "");

        String secret = chiffrement.dechiffrer(b.getSecretChiffre(), b.getId());
        Session session = connexions.session(b.getSmtpSecurite(), b.getAdresse());
        try {
            MimeMessage msg = construire(session, b, dest, copie, sujet, texte, pieces, origine);
            msg.saveChanges();
            String messageId = "<" + UUID.randomUUID() + "@" + domaine(b.getAdresse()) + ">";
            msg.setHeader("Message-ID", messageId);

            // Enregistré avant l'envoi : une erreur de base empêche l'envoi, un échec d'envoi annule l'enregistrement
            Mail m = new Mail();
            m.setOrganisationId(b.getOrganisationId());
            m.setBoiteMailId(b.getId());
            m.setDirection("SORTANT");
            m.setMessageId(messageId);
            m.setExpediteur(b.getAdresse());
            m.setDestinataires(joindre(dest));
            if (copie.length > 0) m.setCopie(joindre(copie));
            m.setObjet(sujet);
            m.setCorps(texte);
            m.setStatut(StatutMail.TRAITE);
            m.setAssigneA(a.id());
            m.setRecuLe(Instant.now());
            m = mails.saveAndFlush(m);

            Address[] tous = concat(dest, copie);
            connexions.envoyer(session, b.getSmtpHote(), b.getSmtpPort(), b.getSmtpSecurite(),
                    b.getIdentifiant(), secret, msg, tous);

            for (PieceEnvoi p : pieces) { // copie exacte de ce qui a été envoyé
                fichierService.enregistrerPieceJointeEntrante(b.getOrganisationId(), m.getId(),
                        p.nom(), p.contenu());
            }
            return m;
        } catch (AuthenticationFailedException e) {
            log.warn("Authentification SMTP refusée pour la boîte {}", b.getId());
            throw erreur(HttpStatus.BAD_GATEWAY,
                    "Authentification SMTP refusée : contactez un administrateur");
        } catch (MessagingException e) {
            log.warn("Envoi impossible depuis la boîte {} : {}", b.getId(), e.getMessage());
            throw erreur(HttpStatus.BAD_GATEWAY, "Le serveur de messagerie n'a pas accepté le mail");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    private MimeMessage construire(Session session, BoiteMail b, InternetAddress[] to,
                                   InternetAddress[] cc, String objet, String corps,
                                   List<PieceEnvoi> pieces, Mail origine)
            throws MessagingException, UnsupportedEncodingException {
        MimeMessage msg = new MimeMessage(session);
        msg.setFrom(new InternetAddress(b.getAdresse(), b.getNom(), "UTF-8")); // jamais saisi par l'utilisateur
        msg.setRecipients(Message.RecipientType.TO, to);
        if (cc.length > 0) msg.setRecipients(Message.RecipientType.CC, cc);
        msg.setSubject(objet, "UTF-8");
        msg.setSentDate(new Date());
        if (origine != null && origine.getMessageId() != null
                && !origine.getMessageId().endsWith("@mailflow.local>")) {
            msg.setHeader("In-Reply-To", origine.getMessageId());
            msg.setHeader("References", origine.getMessageId());
        }
        if (pieces.isEmpty()) {
            msg.setText(corps, "UTF-8");
        } else {
            MimeMultipart mp = new MimeMultipart("mixed");
            MimeBodyPart texte = new MimeBodyPart();
            texte.setText(corps, "UTF-8");
            mp.addBodyPart(texte);
            for (PieceEnvoi p : pieces) {
                MimeBodyPart bp = new MimeBodyPart();
                bp.setDataHandler(new DataHandler(new ByteArrayDataSource(p.contenu(), p.typeMime())));
                bp.setFileName(p.nom());
                bp.setDisposition(Part.ATTACHMENT);
                mp.addBodyPart(bp);
            }
            msg.setContent(mp);
        }
        return msg;
    }

    private List<PieceEnvoi> chargerPieces(Acteur a, List<UUID> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        List<UUID> distincts = ids.stream().distinct().toList();
        if (distincts.size() > MAX_PIECES) {
            throw erreur(HttpStatus.BAD_REQUEST, "Trop de pièces jointes (10 maximum)");
        }
        List<PieceEnvoi> pieces = new ArrayList<>();
        long total = 0;
        for (UUID id : distincts) {
            var t = fichierService.telecharger(a, id); // 404 ou 403 sans droit de lecture
            try (InputStream in = t.contenu()) {
                long reste = TAILLE_MAX_PIECES - total;
                byte[] data = in.readNBytes((int) reste + 1);
                if (data.length > reste) {
                    throw erreur(HttpStatus.BAD_REQUEST, "Pièces jointes trop volumineuses (20 Mo maximum)");
                }
                total += data.length;
                pieces.add(new PieceEnvoi(t.fichier().getNom(), t.fichier().getTypeMime(), data));
            } catch (IOException e) {
                throw erreur(HttpStatus.INTERNAL_SERVER_ERROR, "Pièce jointe illisible");
            }
        }
        return pieces;
    }

    private BoiteMail boite(Acteur a, UUID id) {
        return boites.findByIdAndOrganisationId(id, a.organisationId())
                .orElseThrow(() -> erreur(HttpStatus.BAD_REQUEST, "Boîte d'envoi invalide"));
    }

    private static InternetAddress[] adresses(List<String> liste) {
        if (liste == null) return new InternetAddress[0];
        List<InternetAddress> res = new ArrayList<>();
        for (String s : liste) {
            try {
                InternetAddress ia = new InternetAddress(s.trim(), true);
                ia.validate();
                res.add(ia);
            } catch (AddressException e) {
                throw erreur(HttpStatus.BAD_REQUEST, "Adresse de destinataire invalide");
            }
        }
        return res.toArray(new InternetAddress[0]);
    }

    private static jakarta.mail.Address[] concat(InternetAddress[] a, InternetAddress[] b) {
        jakarta.mail.Address[] r = new jakarta.mail.Address[a.length + b.length];
        System.arraycopy(a, 0, r, 0, a.length);
        System.arraycopy(b, 0, r, a.length, b.length);
        return r;
    }

    private static String joindre(InternetAddress[] adresses) {
        return Arrays.stream(adresses).map(InternetAddress::getAddress).collect(Collectors.joining(","));
    }

    private static List<String> separer(String valeur) {
        if (valeur == null || valeur.isBlank()) return List.of();
        return Arrays.stream(valeur.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    private static boolean contient(List<String> liste, String s) {
        return liste.stream().anyMatch(x -> x.equalsIgnoreCase(s));
    }

    private static String domaine(String adresse) {
        int i = adresse.lastIndexOf('@');
        return i < 0 ? "mailflow.local" : adresse.substring(i + 1);
    }

    private static String nettoyer(String s) {
        return s == null ? "" : s.replaceAll("\\p{Cntrl}", " ").trim();
    }

    private static ResponseStatusException erreur(HttpStatus statut, String message) {
        return new ResponseStatusException(statut, message);
    }
}