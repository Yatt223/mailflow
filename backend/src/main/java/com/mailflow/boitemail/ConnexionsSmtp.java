package com.mailflow.boitemail;

import jakarta.mail.Address;
import jakarta.mail.AuthenticationFailedException;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.util.Properties;

@Slf4j
@Component
@RequiredArgsConstructor
public class ConnexionsSmtp {
    private final ValidateurHote validateur;

    private static String proto(SecuriteConnexion securite) {
        return securite == SecuriteConnexion.SSL ? "smtps" : "smtp";
    }

    public Session session(SecuriteConnexion securite, String adresseEnveloppe) {
        String proto = proto(securite);
        Properties p = new Properties();
        p.put("mail." + proto + ".auth", "true");
        p.put("mail." + proto + ".connectiontimeout", "10000");
        p.put("mail." + proto + ".timeout", "30000");
        p.put("mail." + proto + ".writetimeout", "30000");
        p.put("mail.mime.encodefilename", "true");
        if (adresseEnveloppe != null) p.put("mail." + proto + ".from", adresseEnveloppe);
        if (securite != SecuriteConnexion.AUCUNE) {
            p.put("mail." + proto + ".ssl.checkserveridentity", "true");
            p.put("mail." + proto + ".ssl.protocols", "TLSv1.2 TLSv1.3");
        }
        if (securite == SecuriteConnexion.STARTTLS) {
            p.put("mail.smtp.starttls.enable", "true");
            p.put("mail.smtp.starttls.required", "true");
        }
        return Session.getInstance(p);
    }

    public void envoyer(Session session, String hote, int port, SecuriteConnexion securite,
                        String identifiant, String secret, MimeMessage message,
                        Address[] destinataires) throws MessagingException {
        validateur.verifierSmtp(hote, port, securite); // revérifié à chaque envoi
        try (Transport t = session.getTransport(proto(securite))) {
            t.connect(hote.trim(), port, identifiant, secret);
            t.sendMessage(message, destinataires);
        }
    }

    public void tester(String hote, int port, SecuriteConnexion securite,
                       String identifiant, String secret) {
        validateur.verifierSmtp(hote, port, securite);
        try (Transport t = session(securite, null).getTransport(proto(securite))) {
            t.connect(hote.trim(), port, identifiant, secret);
        } catch (AuthenticationFailedException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Authentification SMTP refusée par le serveur");
        } catch (MessagingException e) {
            log.warn("Test de connexion SMTP en échec : {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Connexion SMTP impossible : vérifiez l'hôte, le port et le chiffrement");
        }
    }
}