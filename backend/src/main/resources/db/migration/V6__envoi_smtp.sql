ALTER TABLE boite_mail
    ADD COLUMN smtp_hote     VARCHAR(255),
    ADD COLUMN smtp_port     INT CHECK (smtp_port IS NULL OR smtp_port BETWEEN 1 AND 65535),
    ADD COLUMN smtp_securite VARCHAR(10)
        CHECK (smtp_securite IS NULL OR smtp_securite IN ('SSL', 'STARTTLS', 'AUCUNE'));

CREATE INDEX ix_mail_org_direction_date ON mail (organisation_id, direction, cree_le);