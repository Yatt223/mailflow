package com.mailflow.utilisateur;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.UUID;
import java.util.Comparator;
import com.mailflow.auth.JetonRafraichissementRepository;
import com.mailflow.auth.LimiteurEssais;
import java.time.Instant;

@Service
@RequiredArgsConstructor
public class UtilisateurService {
    private final UtilisateurRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final JetonRafraichissementRepository jetons;
    private final LimiteurEssais limiteur;

    @Transactional
    public Utilisateur creer(UUID organisationId, String email, String motDePasse,
                             String prenom, String nom, Role role) {
        String emailNormalise = email.trim().toLowerCase();
        if (repository.existsByEmailIgnoreCase(emailNormalise)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email déjà utilisé");
        }
        Utilisateur u = new Utilisateur();
        u.setOrganisationId(organisationId);
        u.setEmail(emailNormalise);
        u.setMotDePasseHash(passwordEncoder.encode(motDePasse));
        u.setPrenom(prenom.trim());
        u.setNom(nom.trim());
        u.setRole(role);
        return repository.save(u);
    }

    public List<Utilisateur> annuaire(UUID organisationId) {
        return repository.findByOrganisationId(organisationId).stream()
                .filter(Utilisateur::isActif)
                .sorted(Comparator.comparing(Utilisateur::getNom, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(Utilisateur::getPrenom, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional
    public Utilisateur modifier(UUID organisationId, UUID acteurId, UUID id, Role role, Boolean actif) {
        if (role == null && actif == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rien à modifier");
        }
        Utilisateur u = repository.findById(id)
                .filter(x -> x.getOrganisationId().equals(organisationId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable"));

        boolean changeSonRole = role != null && role != u.getRole();
        boolean sedesactive = Boolean.FALSE.equals(actif) && u.isActif();
        if (u.getId().equals(acteurId) && (changeSonRole || sedesactive)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Vous ne pouvez pas modifier votre propre rôle ni vous désactiver");
        }

        boolean perdAdmin = u.getRole() == Role.ADMIN && u.isActif()
                && ((role != null && role != Role.ADMIN) || Boolean.FALSE.equals(actif));
        if (perdAdmin && repository.countByOrganisationIdAndRoleAndActifTrue(organisationId, Role.ADMIN) <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Il doit rester au moins un administrateur actif");
        }

        boolean changement = changeSonRole || (actif != null && actif != u.isActif());
        if (role != null) u.setRole(role);
        if (actif != null) u.setActif(actif);
        if (changement) {
            // Les jetons d'accès déjà émis sont refusés dès le prochain appel. Pour un changement de rôle,
            // la session se renouvelle d'elle-même avec le nouveau rôle ; une désactivation ferme les sessions.
            u.setSessionsValidesDepuis(Instant.now());
        }
        Utilisateur enregistre = repository.saveAndFlush(u);
        if (changement && !enregistre.isActif()) jetons.supprimerDeLUtilisateur(id);
        return enregistre;
    }

    /** Changement par l'utilisateur lui-même : toutes ses sessions sont fermées, l'appelant en rouvre une. */
    @Transactional
    public Utilisateur changerMotDePasse(UUID id, String actuel, String nouveau) {
        String cle = "mdp|" + id;
        limiteur.verifier(cle);
        Utilisateur u = repository.findById(id).filter(Utilisateur::isActif)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session invalide"));
        if (!passwordEncoder.matches(actuel, u.getMotDePasseHash())) {
            limiteur.echec(cle);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Mot de passe actuel incorrect");
        }
        if (passwordEncoder.matches(nouveau, u.getMotDePasseHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nouveau mot de passe doit être différent");
        }
        limiteur.reussite(cle);
        u.setMotDePasseHash(passwordEncoder.encode(nouveau));
        u.setMotDePasseAChanger(false);
        u.setSessionsValidesDepuis(Instant.now());
        Utilisateur enregistre = repository.saveAndFlush(u);
        jetons.supprimerDeLUtilisateur(id);
        return enregistre;
    }

    /** Réinitialisation par un administrateur : mot de passe temporaire, à changer à la prochaine connexion. */
    @Transactional
    public void reinitialiserMotDePasse(UUID organisationId, UUID acteurId, UUID id, String motDePasse) {
        if (id.equals(acteurId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Utilisez le changement de mot de passe pour votre propre compte");
        }
        Utilisateur u = repository.findById(id)
                .filter(x -> x.getOrganisationId().equals(organisationId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable"));
        u.setMotDePasseHash(passwordEncoder.encode(motDePasse));
        u.setMotDePasseAChanger(true);
        u.setSessionsValidesDepuis(Instant.now());
        repository.saveAndFlush(u);
        jetons.supprimerDeLUtilisateur(id);
    }

    public List<Utilisateur> lister(UUID organisationId) {
        return repository.findByOrganisationId(organisationId);
    }
}