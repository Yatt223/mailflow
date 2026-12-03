package com.mailflow.utilisateur;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangementMotDePasseRequest(
        @NotBlank @Size(max = 100) String motDePasseActuel,
        @NotBlank @Size(min = 12, max = 100) String nouveauMotDePasse) {}