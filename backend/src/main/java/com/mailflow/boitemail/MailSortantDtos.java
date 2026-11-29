package com.mailflow.boitemail;

import jakarta.validation.constraints.*;
import java.util.List;
import java.util.UUID;

public final class MailSortantDtos {
    private MailSortantDtos() {}

    public record EnvoiMailRequest(
            @NotNull UUID boiteMailId,
            @NotEmpty @Size(max = 50) List<@NotBlank @Email String> destinataires,
            @Size(max = 50) List<@NotBlank @Email String> copie,
            @NotBlank @Size(max = 500) String objet,
            @NotNull @Size(max = 200000) String corps,
            @Size(max = 10) List<UUID> fichierIds) {}

    public record ReponseRequest(
            UUID boiteMailId, // facultatif : par défaut, la boîte qui a reçu le mail
            boolean repondreATous,
            @NotNull @Size(max = 200000) String corps,
            @Size(max = 10) List<UUID> fichierIds) {}
}