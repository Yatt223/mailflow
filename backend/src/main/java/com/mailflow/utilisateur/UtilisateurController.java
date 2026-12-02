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

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class UtilisateurController {
    private final UtilisateurService service;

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

    @GetMapping("/annuaire")
    public List<AnnuaireResponse> annuaire(@AuthenticationPrincipal Jwt jwt) {
        UUID orgId = UUID.fromString(jwt.getClaimAsString("org"));
        return service.annuaire(orgId).stream().map(AnnuaireResponse::from).toList();
    }
}