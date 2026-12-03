package com.mailflow.utilisateur;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReinitialisationMotDePasseRequest(@NotBlank @Size(min = 12, max = 100) String motDePasse) {}