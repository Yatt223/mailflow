package com.mailflow.utilisateur;

// Au moins un des deux champs doit être renseigné
public record ModificationUtilisateurRequest(Role role, Boolean actif) {}