package com.mailflow.auth;

// Jeton d'accès (renvoyé dans le corps) et jeton de rafraîchissement (placé dans un cookie)
public record SessionOuverte(TokenResponse acces, String jetonRafraichissement) {}