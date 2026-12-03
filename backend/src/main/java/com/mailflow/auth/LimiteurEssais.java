package com.mailflow.auth;

import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Limite les tentatives ratées : 5 échecs en 15 minutes bloquent la clé concernée. */
@Component
public class LimiteurEssais {
    private static final int MAX_ECHECS = 5;
    private static final Duration FENETRE = Duration.ofMinutes(15);

    private final Map<String, Deque<Instant>> echecs = new ConcurrentHashMap<>();

    public void verifier(String cle) {
        Deque<Instant> liste = echecs.get(cle);
        if (liste == null) return;
        synchronized (liste) {
            purger(liste);
            if (liste.size() >= MAX_ECHECS) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop de tentatives");
            }
        }
    }

    public void echec(String cle) {
        Deque<Instant> liste = echecs.computeIfAbsent(cle, k -> new ArrayDeque<>());
        synchronized (liste) {
            purger(liste);
            liste.addLast(Instant.now());
        }
    }

    public void reussite(String cle) {
        echecs.remove(cle);
    }

    private void purger(Deque<Instant> liste) {
        Instant limite = Instant.now().minus(FENETRE);
        while (!liste.isEmpty() && liste.peekFirst().isBefore(limite)) liste.pollFirst();
    }

    @Scheduled(fixedDelay = 600_000, initialDelay = 600_000)
    void nettoyer() {
        echecs.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                purger(e.getValue());
                return e.getValue().isEmpty();
            }
        });
    }
}