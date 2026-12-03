package com.mailflow.auth;

import com.mailflow.audit.AuditService;
import com.mailflow.organisation.Organisation;
import com.mailflow.organisation.OrganisationRepository;
import com.mailflow.utilisateur.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {
    // Comparé quand l'email est inconnu, pour que la réponse prenne le même temps
    private static final String HASH_FACTICE = new BCryptPasswordEncoder().encode("hash-factice");

    private final OrganisationRepository organisations;
    private final UtilisateurRepository utilisateurs;
    private final UtilisateurService utilisateurService;
    private final PasswordEncoder passwordEncoder;
    private final SessionService sessions;
    private final AuditService audit;
    private final LimiteurEssais limiteur;

    @Transactional
    public SessionOuverte inscrire(InscriptionRequest req, String ip) {
        Organisation org = new Organisation();
        org.setNom(req.organisation().trim());
        org = organisations.save(org);
        Utilisateur admin = utilisateurService.creer(org.getId(), req.email(),
                req.motDePasse(), req.prenom(), req.nom(), Role.ADMIN);
        audit.enregistrer(org.getId(), admin.getId(), "ORGANISATION_CREEE", "ORGANISATION",
                org.getId(), Map.of("ip", String.valueOf(ip)));
        return sessions.ouvrir(admin, ip);
    }

    public SessionOuverte connecter(ConnexionRequest req, String ip) {
        String email = req.email().trim();
        // La clé associe l'adresse IP et le compte : un tiers ne peut pas verrouiller le compte d'un autre depuis son poste
        String cle = ip + "|" + email.toLowerCase(Locale.ROOT);
        limiteur.verifier(cle);

        Optional<Utilisateur> candidat = utilisateurs.findByEmailIgnoreCase(email);
        String hash = candidat.map(Utilisateur::getMotDePasseHash).orElse(HASH_FACTICE);
        boolean motDePasseValide = passwordEncoder.matches(req.motDePasse(), hash);
        boolean valide = motDePasseValide && candidat.filter(Utilisateur::isActif).isPresent();

        if (!valide) {
            limiteur.echec(cle);
            if (candidat.isPresent()) {
                Utilisateur u = candidat.get();
                audit.enregistrer(u.getOrganisationId(), u.getId(), "CONNEXION_ECHEC", "UTILISATEUR",
                        u.getId(), Map.of("ip", String.valueOf(ip)));
            } else {
                // Aucune organisation à laquelle rattacher la ligne d'audit : simple trace applicative
                log.warn("Connexion refusée pour un email inconnu depuis {}", ip);
            }
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiants invalides");
        }
        limiteur.reussite(cle);
        Utilisateur u = candidat.get();
        audit.enregistrer(u.getOrganisationId(), u.getId(), "CONNEXION", "UTILISATEUR",
                u.getId(), Map.of("ip", String.valueOf(ip)));
        return sessions.ouvrir(u, ip);
    }
}