package com.mailflow.auth;

import com.mailflow.utilisateur.EtatSession;
import com.mailflow.utilisateur.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class EtatSessionValidateur implements OAuth2TokenValidator<Jwt> {
    private static final OAuth2Error REVOQUE =
            new OAuth2Error("invalid_token", "Session révoquée ou compte désactivé", null);

    private final UtilisateurRepository utilisateurs;

    @Override
    public OAuth2TokenValidatorResult validate(Jwt jwt) {
        try {
            UUID id = UUID.fromString(jwt.getSubject());
            Instant emission = jwt.getIssuedAt();
            boolean valide = emission != null && utilisateurs.etatSession(id)
                    .filter(EtatSession::getActif)
                    // Le jeton ne porte que des secondes : on compare à la seconde près
                    .filter(e -> !emission.isBefore(e.getSessionsValidesDepuis().truncatedTo(ChronoUnit.SECONDS)))
                    .isPresent();
            return valide ? OAuth2TokenValidatorResult.success() : OAuth2TokenValidatorResult.failure(REVOQUE);
        } catch (RuntimeException e) {
            // En cas de doute (base indisponible, jeton mal formé), on refuse
            return OAuth2TokenValidatorResult.failure(REVOQUE);
        }
    }
}