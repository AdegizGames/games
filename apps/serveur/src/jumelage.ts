import { randomInt } from 'node:crypto';
import type { Requeteur } from './bd.ts';
import { genererJeton, hacherJeton } from './securite.ts';

export const DUREE_JUMELAGE_MINUTES = 10;
export const LONGUEUR_CODE_JUMELAGE = 6;

const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ23456789';

export function genererCodeJumelage(): string {
    return Array.from(
        { length: LONGUEUR_CODE_JUMELAGE },
        () => ALPHABET[randomInt(ALPHABET.length)],
    ).join('');
}

export function normaliserCode(code: string): string {
    return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function creerJumelage(
    bd: Requeteur,
): Promise<{ code: string; secret: string; expireLe: Date }> {
    await bd.query('DELETE FROM jumelages WHERE expire_le <= now()');
    const secret = genererJeton();
    const { rows } = await bd.query<{ code: string; expireLe: Date }>(
        `INSERT INTO jumelages (code, secret_hache, expire_le) VALUES ($1, $2, now() + make_interval(mins => $3)) RETURNING code, expire_le AS "expireLe"`,
        [genererCodeJumelage(), hacherJeton(secret), DUREE_JUMELAGE_MINUTES],
    );
    const { code, expireLe } = rows[0] as { code: string; expireLe: Date };
    return { code, secret, expireLe };
}

export async function approuverJumelage(
    bd: Requeteur,
    code: string,
    compteId: string,
): Promise<boolean> {
    const { rowCount } = await bd.query(
        'UPDATE jumelages SET approuve_par = $2 WHERE code = $1 AND approuve_par IS NULL AND expire_le > now()',
        [normaliserCode(code), compteId],
    );
    return rowCount === 1;
}

export async function consommerJumelage(
    bd: Requeteur,
    secret: string,
): Promise<
    { etat: 'attente' | 'expire' } | { etat: 'approuve'; compteId: string }
> {
    const empreinte = hacherJeton(secret);
    const approuve = await bd.query<{ compteId: string }>(
        'DELETE FROM jumelages WHERE secret_hache = $1 AND approuve_par IS NOT NULL AND expire_le > now() RETURNING approuve_par AS "compteId"',
        [empreinte],
    );
    const ligne = approuve.rows[0];
    if (ligne) {
        return { etat: 'approuve', compteId: ligne.compteId };
    }
    const { rowCount } = await bd.query(
        'SELECT 1 FROM jumelages WHERE secret_hache = $1 AND expire_le > now()',
        [empreinte],
    );
    return { etat: rowCount === 1 ? 'attente' : 'expire' };
}
