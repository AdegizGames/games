CREATE TABLE comptes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    pseudo text NOT NULL,
    courriel text NOT NULL,
    mot_de_passe text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin', 'joueur')),
    cree_le timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX comptes_pseudo_unique ON comptes (lower(pseudo));
CREATE UNIQUE INDEX comptes_courriel_unique ON comptes (lower(courriel));

CREATE TABLE invitations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    jeton_hache text NOT NULL UNIQUE,
    role text NOT NULL CHECK (role IN ('admin', 'joueur')),
    cree_par uuid REFERENCES comptes (id) ON DELETE SET NULL,
    cree_le timestamptz NOT NULL DEFAULT now(),
    expire_le timestamptz NOT NULL,
    utilisee_le timestamptz,
    utilisee_par uuid REFERENCES comptes (id) ON DELETE SET NULL
);

CREATE TABLE sessions (
    jeton_hache text PRIMARY KEY,
    compte_id uuid NOT NULL REFERENCES comptes (id) ON DELETE CASCADE,
    cree_le timestamptz NOT NULL DEFAULT now(),
    expire_le timestamptz NOT NULL
);

CREATE INDEX sessions_compte ON sessions (compte_id);
