CREATE TABLE favoris (
    compte_id uuid NOT NULL REFERENCES comptes (id) ON DELETE CASCADE,
    jeu text NOT NULL,
    ajoute_le timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (compte_id, jeu)
);
