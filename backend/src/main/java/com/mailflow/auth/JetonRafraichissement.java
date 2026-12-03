package com.mailflow.auth;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "jeton_rafraichissement")
@Getter @Setter @NoArgsConstructor
public class JetonRafraichissement {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "utilisateur_id", nullable = false)
    private UUID utilisateurId;

    // Tous les jetons issus d'une même connexion partagent la famille
    @Column(name = "famille_id", nullable = false)
    private UUID familleId;

    @Column(name = "jeton_hash", nullable = false)
    private String jetonHash;

    @Column(name = "debut_le", nullable = false)
    private Instant debutLe;

    @Column(name = "cree_le", nullable = false, updatable = false)
    private Instant creeLe = Instant.now();

    @Column(name = "expire_le", nullable = false)
    private Instant expireLe;

    @Column(name = "utilise_le")
    private Instant utiliseLe;

    @Column(length = 64)
    private String ip;
}