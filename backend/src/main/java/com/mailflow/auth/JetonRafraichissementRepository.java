package com.mailflow.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface JetonRafraichissementRepository extends JpaRepository<JetonRafraichissement, UUID> {

    Optional<JetonRafraichissement> findByJetonHash(String jetonHash);

    // Un seul appel peut échanger un jeton : le second obtient 0 ligne
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update JetonRafraichissement t set t.utiliseLe = :quand where t.id = :id and t.utiliseLe is null")
    int marquerUtilise(@Param("id") UUID id, @Param("quand") Instant quand);

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from JetonRafraichissement t where t.familleId = :famille")
    int supprimerFamille(@Param("famille") UUID famille);

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from JetonRafraichissement t where t.utilisateurId = :utilisateur")
    int supprimerDeLUtilisateur(@Param("utilisateur") UUID utilisateur);

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from JetonRafraichissement t where t.expireLe < :limite")
    int supprimerExpires(@Param("limite") Instant limite);
}