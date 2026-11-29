package com.mailflow.boitemail;

import com.mailflow.auth.Acteur;
import com.mailflow.boitemail.MailSortantDtos.*;
import com.mailflow.mail.MailResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/mails")
@RequiredArgsConstructor
public class MailSortantController {
    private final MailSortantService service;

    private static final String ECRIVAINS = "hasAnyRole('ADMIN','MANAGER','AGENT')";

    @PostMapping("/envoi")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(ECRIVAINS)
    public MailResponse envoyer(@AuthenticationPrincipal Jwt jwt,
                                @Valid @RequestBody EnvoiMailRequest req) {
        return MailResponse.from(service.envoyer(Acteur.de(jwt), req.boiteMailId(),
                req.destinataires(), req.copie(), req.objet(), req.corps(), req.fichierIds()));
    }

    @PostMapping("/{id}/reponse")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(ECRIVAINS)
    public MailResponse repondre(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                 @Valid @RequestBody ReponseRequest req) {
        return MailResponse.from(service.repondre(Acteur.de(jwt), id, req.boiteMailId(),
                req.repondreATous(), req.corps(), req.fichierIds()));
    }
}