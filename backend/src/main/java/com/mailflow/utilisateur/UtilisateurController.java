package com.mailflow.utilisateur;


import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.mailflow.auth.CookieSession;
import com.mailflow.auth.SessionOuverte;
import com.mailflow.auth.SessionService;
import com.mailflow.auth.TokenResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;


@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class UtilisateurController {
    private final UtilisateurService service;
    private final SessionService sessions;
    private final CookieSession cookie;

    @GetMapping("/moi")
    public Map<String, Object> moi(@AuthenticationPrincipal Jwt jwt) {
        return Map.of(
                "id", jwt.getSubject(),
                "email", jwt.getClaimAsString("email"),
                "role", jwt.getClaimAsString("role"),
                "organisationId", jwt.getClaimAsString("org"));
    }

    @GetMapping("/utilisateurs")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public List<UtilisateurResponse> lister(@AuthenticationPrincipal Jwt jwt) {
        UUID orgId = UUID.fromString(jwt.getClaimAsString("org"));
        return service.lister(orgId).stream().map(UtilisateurResponse::from).toList();
    }

    @PatchMapping("/utilisateurs/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public UtilisateurResponse modifier(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                        @RequestBody ModificationUtilisateurRequest req) {
        UUID orgId = UUID.fromString(jwt.getClaimAsString("org"));
        UUID acteurId = UUID.fromString(jwt.getSubject());
        return UtilisateurResponse.from(service.modifier(orgId, acteurId, id, req.role(), req.actif()));
    }

    @PostMapping("/utilisateurs")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    //@Audit(action = "UTILISATEUR_CREE", type = "EQUIPE")
    public UtilisateurResponse creer(@AuthenticationPrincipal Jwt jwt,
                                     @Valid @RequestBody CreationUtilisateurRequest req) {
        UUID orgId = UUID.fromString(jwt.getClaimAsString("org"));
        return UtilisateurResponse.from(service.creer(orgId, req.email(), req.motDePasse(),
                req.prenom(), req.nom(), req.role()));
    }

    @PutMapping("/moi/mot-de-passe")
    public ResponseEntity<TokenResponse> changerMotDePasse(@AuthenticationPrincipal Jwt jwt,
                                                           @Valid @RequestBody ChangementMotDePasseRequest req, HttpServletRequest http) {
        Utilisateur u = service.changerMotDePasse(UUID.fromString(jwt.getSubject()),
                req.motDePasseActuel(), req.nouveauMotDePasse());
        SessionOuverte session = sessions.ouvrir(u, http.getRemoteAddr());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.creer(session.jetonRafraichissement()))
                .body(session.acces());
    }

    @PostMapping("/utilisateurs/{id}/mot-de-passe")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMIN')")
    public void reinitialiserMotDePasse(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                        @Valid @RequestBody ReinitialisationMotDePasseRequest req) {
        UUID orgId = UUID.fromString(jwt.getClaimAsString("org"));
        UUID acteurId = UUID.fromString(jwt.getSubject());
        service.reinitialiserMotDePasse(orgId, acteurId, id, req.motDePasse());
    }

    @GetMapping("/annuaire")
    public List<AnnuaireResponse> annuaire(@AuthenticationPrincipal Jwt jwt) {
        UUID orgId = UUID.fromString(jwt.getClaimAsString("org"));
        return service.annuaire(orgId).stream().map(AnnuaireResponse::from).toList();
    }
}