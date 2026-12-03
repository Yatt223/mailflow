package com.mailflow.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import java.time.Duration;

@Component
public class CookieSession {
    public static final String NOM = "mailflow_rt";

    private final boolean secure;

    public CookieSession(@Value("${mailflow.session.cookie-secure:true}") boolean secure) {
        this.secure = secure;
    }

    // Cookie de session (sans durée) : il disparaît à la fermeture du navigateur.
    // httpOnly : illisible par JavaScript. Path limité : envoyé seulement aux endpoints d'authentification.
    public String creer(String jeton) {
        return ResponseCookie.from(NOM, jeton)
                .httpOnly(true).secure(secure).sameSite("Strict").path("/api/auth")
                .build().toString();
    }

    public String supprimer() {
        return ResponseCookie.from(NOM, "")
                .httpOnly(true).secure(secure).sameSite("Strict").path("/api/auth")
                .maxAge(Duration.ZERO)
                .build().toString();
    }
}