package com.mailflow.utilisateur;

import java.util.UUID;

// Annuaire de l'organisation : pas d'email, juste de quoi désigner un collègue
public record AnnuaireResponse(UUID id, String prenom, String nom, Role role) {
    public static AnnuaireResponse from(Utilisateur u) {
        return new AnnuaireResponse(u.getId(), u.getPrenom(), u.getNom(), u.getRole());
    }
}