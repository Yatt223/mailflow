package com.mailflow.utilisateur;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UtilisateurRepository extends JpaRepository<Utilisateur, UUID> {
    Optional<Utilisateur> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    List<Utilisateur> findByOrganisationId(UUID organisationId);
    long countByOrganisationIdAndRoleAndActifTrue(UUID organisationId, Role role);

    @Query("select u.actif as actif, u.sessionsValidesDepuis as sessionsValidesDepuis "
            + "from Utilisateur u where u.id = :id")
    Optional<EtatSession> etatSession(@Param("id") UUID id);
}