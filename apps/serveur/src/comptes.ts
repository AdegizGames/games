import type { Requeteur } from './bd.ts';
import { genererJeton, hacherJeton } from './securite.ts';

export type Role = 'admin' | 'joueur';

export interface Compte {
    id: string;
    pseudo: string;
    courriel: string;
    motDePasse: string;
    role: Role;
}

export type Appareil = 'personnel' | 'tele';

export interface CompteConnecte extends Compte {
    appareil: Appareil;
    sessionId: string;
}

export interface Invitation {
    id: string;
    role: Role;
    creeLe: Date;
    expireLe: Date;
    utiliseeLe: Date | null;
    utiliseePar: string | null;
}

export const DUREE_SESSION_JOURS = 30;
export const DUREE_INVITATION_JOURS = 7;

const COLONNES_COMPTE =
    'id, pseudo, courriel, mot_de_passe AS "motDePasse", role';

export async function trouverCompte(
    bd: Requeteur,
    identifiant: string,
): Promise<Compte | null> {
    const { rows } = await bd.query<Compte>(
        `SELECT ${COLONNES_COMPTE} FROM comptes WHERE lower(pseudo) = lower($1) OR lower(courriel) = lower($1)`,
        [identifiant],
    );
    return rows[0] ?? null;
}

export async function identifiantsPris(
    bd: Requeteur,
    pseudo: string,
    courriel: string,
): Promise<'pseudo' | 'courriel' | null> {
    const { rows } = await bd.query<{ pseudo: string }>(
        'SELECT pseudo FROM comptes WHERE lower(pseudo) = lower($1) OR lower(courriel) = lower($2)',
        [pseudo, courriel],
    );
    const trouve = rows[0];
    if (!trouve) {
        return null;
    }
    return trouve.pseudo.toLowerCase() === pseudo.toLowerCase()
        ? 'pseudo'
        : 'courriel';
}

export async function creerCompte(
    bd: Requeteur,
    compte: Omit<Compte, 'id'>,
): Promise<Compte> {
    const { rows } = await bd.query<Compte>(
        `INSERT INTO comptes (pseudo, courriel, mot_de_passe, role) VALUES ($1, $2, $3, $4) RETURNING ${COLONNES_COMPTE}`,
        [compte.pseudo, compte.courriel, compte.motDePasse, compte.role],
    );
    return rows[0] as Compte;
}

export async function compteParId(bd: Requeteur, id: string): Promise<Compte> {
    const { rows } = await bd.query<Compte>(
        `SELECT ${COLONNES_COMPTE} FROM comptes WHERE id = $1`,
        [id],
    );
    return rows[0] as Compte;
}

export async function creerSession(
    bd: Requeteur,
    compteId: string,
    appareil: Appareil,
): Promise<string> {
    const jeton = genererJeton();
    await bd.query(
        `INSERT INTO sessions (jeton_hache, compte_id, appareil, expire_le) VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
        [hacherJeton(jeton), compteId, appareil, DUREE_SESSION_JOURS],
    );
    return jeton;
}

export async function compteDeSession(
    bd: Requeteur,
    jeton: string,
): Promise<CompteConnecte | null> {
    const { rows } = await bd.query<CompteConnecte>(
        `SELECT c.id, c.pseudo, c.courriel, c.mot_de_passe AS "motDePasse", c.role, s.appareil, s.jeton_hache AS "sessionId" FROM sessions s JOIN comptes c ON c.id = s.compte_id WHERE s.jeton_hache = $1 AND s.expire_le > now()`,
        [hacherJeton(jeton)],
    );
    return rows[0] ?? null;
}

export async function supprimerSession(
    bd: Requeteur,
    jeton: string,
): Promise<void> {
    await bd.query('DELETE FROM sessions WHERE jeton_hache = $1', [
        hacherJeton(jeton),
    ]);
}

export async function purgerSessions(bd: Requeteur): Promise<void> {
    await bd.query('DELETE FROM sessions WHERE expire_le <= now()');
}

export async function creerInvitation(
    bd: Requeteur,
    role: Role,
    creePar: string | null,
): Promise<{ id: string; jeton: string; role: Role; expireLe: Date }> {
    const jeton = genererJeton();
    const { rows } = await bd.query<{ id: string; expireLe: Date }>(
        `INSERT INTO invitations (jeton_hache, role, cree_par, expire_le) VALUES ($1, $2, $3, now() + make_interval(days => $4)) RETURNING id, expire_le AS "expireLe"`,
        [hacherJeton(jeton), role, creePar, DUREE_INVITATION_JOURS],
    );
    const { id, expireLe } = rows[0] as { id: string; expireLe: Date };
    return { id, jeton, role, expireLe };
}

export async function roleInvitation(
    bd: Requeteur,
    jeton: string,
): Promise<Role | null> {
    const { rows } = await bd.query<{ role: Role }>(
        'SELECT role FROM invitations WHERE jeton_hache = $1 AND utilisee_le IS NULL AND expire_le > now()',
        [hacherJeton(jeton)],
    );
    return rows[0]?.role ?? null;
}

export async function consommerInvitation(
    bd: Requeteur,
    jeton: string,
): Promise<{ id: string; role: Role } | null> {
    const { rows } = await bd.query<{ id: string; role: Role }>(
        'UPDATE invitations SET utilisee_le = now() WHERE jeton_hache = $1 AND utilisee_le IS NULL AND expire_le > now() RETURNING id, role',
        [hacherJeton(jeton)],
    );
    return rows[0] ?? null;
}

export async function lierInvitation(
    bd: Requeteur,
    invitationId: string,
    compteId: string,
): Promise<void> {
    await bd.query('UPDATE invitations SET utilisee_par = $2 WHERE id = $1', [
        invitationId,
        compteId,
    ]);
}

export async function listerInvitations(bd: Requeteur): Promise<Invitation[]> {
    const { rows } = await bd.query<Invitation>(
        `SELECT i.id, i.role, i.cree_le AS "creeLe", i.expire_le AS "expireLe", i.utilisee_le AS "utiliseeLe", c.pseudo AS "utiliseePar" FROM invitations i LEFT JOIN comptes c ON c.id = i.utilisee_par ORDER BY i.cree_le DESC`,
    );
    return rows;
}

export async function revoquerInvitation(
    bd: Requeteur,
    id: string,
): Promise<boolean> {
    const { rowCount } = await bd.query(
        'DELETE FROM invitations WHERE id = $1 AND utilisee_le IS NULL',
        [id],
    );
    return rowCount === 1;
}

export async function listerFavoris(
    bd: Requeteur,
    compteId: string,
): Promise<string[]> {
    const { rows } = await bd.query<{ jeu: string }>(
        'SELECT jeu FROM favoris WHERE compte_id = $1 ORDER BY ajoute_le, jeu',
        [compteId],
    );
    return rows.map((ligne) => ligne.jeu);
}

export async function definirFavori(
    bd: Requeteur,
    compteId: string,
    jeu: string,
    favori: boolean,
): Promise<void> {
    await bd.query(
        favori
            ? 'INSERT INTO favoris (compte_id, jeu) VALUES ($1, $2) ON CONFLICT DO NOTHING'
            : 'DELETE FROM favoris WHERE compte_id = $1 AND jeu = $2',
        [compteId, jeu],
    );
}
