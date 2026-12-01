package com.mailflow.fichier;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public final class FichierDtos {
    private FichierDtos() {}

    public record FichierResponse(UUID id, String nom, String typeMime, long tailleOctets,
                                  UUID proprietaireId, UUID mailId, Instant creeLe) {
        public static FichierResponse from(Fichier f) {
            return new FichierResponse(f.getId(), f.getNom(), f.getTypeMime(),
                    f.getTailleOctets(), f.getProprietaireId(), f.getMailId(), f.getCreeLe());
        }
    }

    // Fichier avec le droit de l'utilisateur courant (propriétaire, modification, lecture)
    public record FichierDroitResponse(UUID id, String nom, String typeMime, long tailleOctets,
                                       UUID proprietaireId, UUID mailId, Instant creeLe, Droit droit) {
        public static FichierDroitResponse from(Fichier f, Droit droit) {
            return new FichierDroitResponse(f.getId(), f.getNom(), f.getTypeMime(),
                    f.getTailleOctets(), f.getProprietaireId(), f.getMailId(), f.getCreeLe(), droit);
        }
    }

    public record RenommageRequest(@NotBlank @Size(max = 255) String nom) {}

    public record PartageRequest(UUID utilisateurId, UUID equipeId,
                                 @NotNull Droit droit, Instant expireLe) {}

    public record PartageResponse(UUID id, UUID utilisateurId, UUID equipeId, Droit droit,
                                  Instant expireLe, Instant creeLe) {
        public static PartageResponse from(Partage p) {
            return new PartageResponse(p.getId(), p.getUtilisateurId(), p.getEquipeId(),
                    p.getDroit(), p.getExpireLe(), p.getCreeLe());
        }
    }
}