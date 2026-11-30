package com.mailflow.audit;

import com.mailflow.auth.Acteur;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.web.access.BearerTokenAccessDeniedHandler;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Component
@RequiredArgsConstructor
public class AuditAccessDeniedHandler implements AccessDeniedHandler {
    private static final Pattern UUID_DANS_CHEMIN = Pattern.compile(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

    private final AuditService audit;
    private final AccessDeniedHandler reponse = new BearerTokenAccessDeniedHandler();

    @Override
    public void handle(HttpServletRequest req, HttpServletResponse res, AccessDeniedException ex)
            throws IOException, ServletException {
        try {
            if (SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken jwt) {
                Acteur a = Acteur.de(jwt.getToken());
                String chemin = req.getRequestURI().replaceAll("\\p{Cntrl}", " ");
                if (chemin.length() > 200) chemin = chemin.substring(0, 200);
                Map<String, String> details = new LinkedHashMap<>();
                details.put("methode", req.getMethod());
                details.put("chemin", chemin);
                details.put("ip", String.valueOf(req.getRemoteAddr()));
                audit.enregistrer(a.organisationId(), a.id(), "ACCES_REFUSE",
                        typeDepuis(chemin), premierUuid(chemin), details);
            }
        } catch (Exception e) {
            log.error("Écriture d'audit impossible pour un accès refusé", e);
        }
        reponse.handle(req, res, ex); // la réponse 403 reste celle de Spring Security
    }

    private static UUID premierUuid(String chemin) {
        Matcher m = UUID_DANS_CHEMIN.matcher(chemin);
        return m.find() ? UUID.fromString(m.group()) : null;
    }

    private static String typeDepuis(String chemin) {
        String[] segments = chemin.split("/");
        String ressource = segments.length > 2 ? segments[2] : "";
        return switch (ressource) {
            case "mails" -> "MAIL";
            case "fichiers", "liens" -> "FICHIER";
            case "equipes" -> "EQUIPE";
            case "boites-mail" -> "BOITE_MAIL";
            case "utilisateurs" -> "UTILISATEUR";
            case "audit" -> "AUDIT";
            default -> "AUTRE";
        };
    }
}