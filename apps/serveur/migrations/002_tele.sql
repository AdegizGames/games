ALTER TABLE sessions
    ADD COLUMN appareil text NOT NULL DEFAULT 'personnel'
    CHECK (appareil IN ('personnel', 'tele'));

CREATE TABLE jumelages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    secret_hache text NOT NULL UNIQUE,
    cree_le timestamptz NOT NULL DEFAULT now(),
    expire_le timestamptz NOT NULL,
    approuve_par uuid REFERENCES comptes (id) ON DELETE CASCADE
);
