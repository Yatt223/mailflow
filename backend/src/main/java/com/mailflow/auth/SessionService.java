package com.mailflow.auth;

import com.mailflow.audit.AuditService;
import com.mailflow.utilisateur.Utilisateur;
import com.mailflow.utilisateur.UtilisateurRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Slf4j
@Service
public class SessionService {
    private static final Pattern FORMAT = Pattern.compile("^[A-Za-z0-9_-]{43}$");
    private static final Duration GRACE = Duration.ofSeconds(10); // deux onglets qui rafraîchissent en même temps
    private static final SecureRandom ALEA = new SecureRandom();

    private final JetonRafraichissementRepository jetons;
    private final UtilisateurRepository utilisateurs;
    private final JwtService jwtService;
    private final AuditService audit;
    private final Duration inactivite;
    private final Duration dureeMax;

    public SessionService(JetonRafraichissementRepository jetons, UtilisateurRepository utilisateurs,
                          JwtService jwtService, AuditService audit,
                          @Value("${mailflow.session.inactivite-minutes:30}") long inactiviteMinutes,
                          @Value("${mailflow.session.duree-max-heures:12}") long dureeMaxHeures) {
        this.jetons = jetons;
        this.utilisateurs = utilisateurs;
        this.jwtService = jwtService;
        this.audit = audit;
        this.inactivite = Duration.ofMinutes(inactiviteMinutes);
        this.dureeMax = Duration.ofHours(dureeMaxHeures);
    }

    /** Ouvre une nouvelle session (connexion, inscription, changement de mot de passe). */
    @Transactional
    public SessionOuverte ouvrir(Utilisateur u, String ip) {
        Instant maintenant = Instant.now();
        String jeton = nouveauJeton();

        JetonRafraichissement t = new JetonRafraichissement();
        t.setUtilisateurId(u.getId());
        t.setFamilleId(UUID.randomUUID());
        t.setJetonHash(hacher(jeton));
        t.setDebutLe(maintenant);
        t.setExpireLe(maintenant.plus(inactivite));
        t.setIp(ip);
        jetons.save(t);
        return new SessionOuverte(jwtService.generer(u), jeton);
    }

    /**
     * Échange un jeton de rafraîchissement contre un nouveau jeton d'accès et un nouveau jeton de rafraîchissement.
     * Les refus ferment la session : on ne doit pas annuler ces suppressions (noRollbackFor).
     */
    @Transactional(noRollbackFor = ResponseStatusException.class)
    public SessionOuverte rafraichir(String jeton, String ip) {
        if (jeton == null || !FORMAT.matcher(jeton).matches()) throw refus();
        JetonRafraichissement t = jetons.findByJetonHash(hacher(jeton)).orElseThrow(SessionService::refus);
        Instant maintenant = Instant.now();

        if (t.getUtiliseLe() != null) {
            if (Duration.between(t.getUtiliseLe(), maintenant).compareTo(GRACE) < 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Rafraîchissement concurrent");
            }
            // Un jeton déjà échangé est rejoué : on suppose un vol et on ferme toute la session
            jetons.supprimerFamille(t.getFamilleId());
            tracer(t.getUtilisateurId(), "SESSION_REVOQUEE_REUTILISATION", ip);
            throw refus();
        }
        if (t.getExpireLe().isBefore(maintenant) || t.getDebutLe().plus(dureeMax).isBefore(maintenant)) {
            jetons.supprimerFamille(t.getFamilleId());
            throw refus();
        }
        Utilisateur u = utilisateurs.findById(t.getUtilisateurId()).filter(Utilisateur::isActif).orElse(null);
        if (u == null) {
            jetons.supprimerFamille(t.getFamilleId());
            throw refus();
        }
        if (jetons.marquerUtilise(t.getId(), maintenant) == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Rafraîchissement concurrent");
        }

        String suivant = nouveauJeton();
        JetonRafraichissement nouveau = new JetonRafraichissement();
        nouveau.setUtilisateurId(u.getId());
        nouveau.setFamilleId(t.getFamilleId());
        nouveau.setJetonHash(hacher(suivant));
        nouveau.setDebutLe(t.getDebutLe());
        Instant expiration = maintenant.plus(inactivite);
        Instant plafond = t.getDebutLe().plus(dureeMax);
        nouveau.setExpireLe(expiration.isBefore(plafond) ? expiration : plafond);
        nouveau.setIp(ip);
        jetons.save(nouveau);
        return new SessionOuverte(jwtService.generer(u), suivant);
    }

    /** Ferme la session à laquelle appartient ce jeton (déconnexion). */
    @Transactional
    public void fermer(String jeton, String ip) {
        if (jeton == null || !FORMAT.matcher(jeton).matches()) return;
        JetonRafraichissement t = jetons.findByJetonHash(hacher(jeton)).orElse(null);
        if (t == null) return;
        UUID utilisateurId = t.getUtilisateurId();
        jetons.supprimerFamille(t.getFamilleId());
        tracer(utilisateurId, "DECONNEXION", ip);
    }

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 60_000)
    @Transactional
    public void nettoyer() {
        jetons.supprimerExpires(Instant.now());
    }

    private void tracer(UUID utilisateurId, String action, String ip) {
        utilisateurs.findById(utilisateurId).ifPresent(u -> audit.enregistrer(
                u.getOrganisationId(), u.getId(), action, "UTILISATEUR", u.getId(),
                Map.of("ip", String.valueOf(ip))));
    }

    private static ResponseStatusException refus() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session invalide");
    }

    private static String nouveauJeton() {
        byte[] octets = new byte[32];
        ALEA.nextBytes(octets);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(octets);
    }

    // Seule l'empreinte est conservée : une fuite de la base ne donne aucun jeton utilisable
    private static String hacher(String jeton) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(jeton.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}