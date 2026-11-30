package com.mailflow.audit;

import com.mailflow.auth.Acteur;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import java.lang.reflect.RecordComponent;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class AuditInterceptor implements HandlerInterceptor {
    static final String ATTR_REPONSE = "mailflow.audit.reponse";

    // Seuls ces champs de la réponse sont enregistrés (plus ceux que la règle ajoute explicitement)
    private static final Set<String> CHAMPS_DE_BASE = Set.of("statut", "droit", "role", "assigneA",
            "equipeId", "utilisateurId", "expireLe", "maxTelechargements", "actif", "direction");
    private static final Set<String> METHODES_MODIFIANTES = Set.of("POST", "PUT", "PATCH", "DELETE");

    private final AuditService audit;
    private final AuditRegles regles;

    @Override
    public void afterCompletion(HttpServletRequest req, HttpServletResponse res,
                                Object handler, Exception ex) {
        // Une exception non résolue (ex. AccessDeniedException) est journalisée par AuditAccessDeniedHandler
        if (!(handler instanceof HandlerMethod) || ex != null) return;
        String patron = (String) req.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (patron == null) return;

        Optional<AuditRegles.Regle> regle = regles.pour(req.getMethod(), patron);
        if (regle.isEmpty()) {
            if (METHODES_MODIFIANTES.contains(req.getMethod())
                    && !patron.startsWith("/api/auth/") && !patron.startsWith("/api/liens/")) {
                log.warn("Aucune règle d'audit pour {} {}", req.getMethod(), patron);
            }
            return;
        }

        int statut = res.getStatus();
        boolean succes = statut >= 200 && statut < 300;
        boolean refus = statut == 403;
        boolean echec = statut == 429 || statut == 502;
        if (!succes && !refus && !echec) return;
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken jwt)) {
            return;
        }

        AuditRegles.Regle r = regle.get();
        try {
            Acteur acteur = Acteur.de(jwt.getToken());
            Map<String, String> details = new LinkedHashMap<>();
            UUID objetId = null;

            @SuppressWarnings("unchecked")
            Map<String, String> variables = (Map<String, String>)
                    req.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
            if (variables != null) {
                objetId = versUuid(variables.get("id"));
                if (objetId == null) objetId = versUuid(variables.get("mailId"));
                for (Map.Entry<String, String> e : variables.entrySet()) {
                    UUID v = versUuid(e.getValue()); // seules les variables UUID : jamais un jeton de lien
                    if (v != null && !v.equals(objetId)) details.put(e.getKey(), v.toString());
                }
            }

            String action;
            if (refus) {
                action = "ACCES_REFUSE";
                details.put("tentative", r.action());
            } else if (echec) {
                action = r.action() + "_ECHEC";
                details.put("statut", String.valueOf(statut));
            } else {
                action = r.action();
                Object corps = req.getAttribute(ATTR_REPONSE);
                if (corps != null && corps.getClass().isRecord()) {
                    for (RecordComponent c : corps.getClass().getRecordComponents()) {
                        Object v = c.getAccessor().invoke(corps);
                        if (v == null) continue;
                        if (c.getName().equals("id") && v instanceof UUID u) {
                            if (objetId == null) objetId = u;
                            else if (!u.equals(objetId)) details.put("creeId", u.toString());
                        } else if (CHAMPS_DE_BASE.contains(c.getName()) || r.champs().contains(c.getName())) {
                            details.put(c.getName(), v.toString());
                        }
                    }
                }
            }
            details.put("ip", String.valueOf(req.getRemoteAddr()));

            audit.enregistrer(acteur.organisationId(), acteur.id(), action, r.typeObjet(), objetId, details);
        } catch (Exception e) {
            log.error("Écriture d'audit impossible pour l'action {}", r.action(), e);
        }
    }

    private static UUID versUuid(String valeur) {
        if (valeur == null) return null;
        try {
            return UUID.fromString(valeur);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}