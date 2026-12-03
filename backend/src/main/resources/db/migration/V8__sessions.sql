ALTER TABLE utilisateur
    ADD COLUMN sessions_valides_depuis TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN mot_de_passe_a_changer  BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE jeton_rafraichissement (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id UUID NOT NULL REFERENCES utilisateur(id) ON DELETE CASCADE,
    famille_id     UUID NOT NULL,
    jeton_hash     VARCHAR(64) NOT NULL UNIQUE,
    debut_le       TIMESTAMPTZ NOT NULL,
    cree_le        TIMESTAMPTZ NOT NULL DEFAULT now(),
    expire_le      TIMESTAMPTZ NOT NULL,
    utilise_le     TIMESTAMPTZ,
    ip             VARCHAR(64)
);
CREATE INDEX ix_jeton_rafraichissement_utilisateur ON jeton_rafraichissement (utilisateur_id);
CREATE INDEX ix_jeton_rafraichissement_famille ON jeton_rafraichissement (famille_id);
CREATE INDEX ix_jeton_rafraichissement_expiration ON jeton_rafraichissement (expire_le);