package com.mailflow.utilisateur;

import java.time.Instant;

public interface EtatSession {
    boolean getActif();
    Instant getSessionsValidesDepuis();
}