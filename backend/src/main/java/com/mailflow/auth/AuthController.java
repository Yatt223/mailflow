package com.mailflow.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private static final String ENTETE = "X-Requested-With";
    private static final String VALEUR = "MailFlow";

    private final AuthService service;
    private final SessionService sessions;
    private final CookieSession cookie;

    @PostMapping("/inscription")
    public ResponseEntity<TokenResponse> inscription(@Valid @RequestBody InscriptionRequest req,
                                                     HttpServletRequest http) {
        return reponse(HttpStatus.CREATED, service.inscrire(req, http.getRemoteAddr()));
    }

    @PostMapping("/connexion")
    public ResponseEntity<TokenResponse> connexion(@Valid @RequestBody ConnexionRequest req,
                                                   HttpServletRequest http) {
        return reponse(HttpStatus.OK, service.connecter(req, http.getRemoteAddr()));
    }

    @PostMapping("/rafraichir")
    public ResponseEntity<TokenResponse> rafraichir(
            @CookieValue(name = CookieSession.NOM, required = false) String jeton,
            @RequestHeader(name = ENTETE, required = false) String entete,
            HttpServletRequest http) {
        exiger(entete);
        try {
            return reponse(HttpStatus.OK, sessions.rafraichir(jeton, http.getRemoteAddr()));
        } catch (ResponseStatusException e) {
            if (e.getStatusCode().value() == HttpStatus.UNAUTHORIZED.value()) {
                // Cookie invalide ou session fermée : on l'efface côté navigateur
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .header(HttpHeaders.SET_COOKIE, cookie.supprimer()).build();
            }
            throw e;
        }
    }

    @PostMapping("/deconnexion")
    public ResponseEntity<Void> deconnexion(
            @CookieValue(name = CookieSession.NOM, required = false) String jeton,
            @RequestHeader(name = ENTETE, required = false) String entete,
            HttpServletRequest http) {
        exiger(entete);
        sessions.fermer(jeton, http.getRemoteAddr());
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie.supprimer()).build();
    }

    private ResponseEntity<TokenResponse> reponse(HttpStatus statut, SessionOuverte session) {
        return ResponseEntity.status(statut)
                .header(HttpHeaders.SET_COOKIE, cookie.creer(session.jetonRafraichissement()))
                .body(session.acces());
    }

    // Une page tierce ne peut pas ajouter cet en-tête : défense en plus du SameSite=Strict du cookie
    private static void exiger(String entete) {
        if (!VALEUR.equals(entete)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "En-tête manquant");
        }
    }
}