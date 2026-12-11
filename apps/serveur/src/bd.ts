import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export type Bd = pg.Pool;
export type Requeteur = Pick<pg.Pool, 'query'>;

const DOSSIER_MIGRATIONS = fileURLToPath(
    new URL('../migrations', import.meta.url),
);

export function ouvrirBd(url: string): Bd {
    const bd = new pg.Pool({ connectionString: url, max: 10 });
    bd.on('error', (erreur) => {
        console.error('Connexion PostgreSQL perdue :', erreur.message);
    });
    return bd;
}

export async function transaction<T>(
    bd: Bd,
    travail: (tx: Requeteur) => Promise<T>,
): Promise<T> {
    const tx = await bd.connect();
    let perdue = false;
    const noterPerte = () => {
        perdue = true;
    };
    tx.on('error', noterPerte);
    try {
        await tx.query('BEGIN');
        const resultat = await travail(tx);
        await tx.query('COMMIT');
        return resultat;
    } catch (erreur) {
        await tx.query('ROLLBACK').catch(noterPerte);
        throw erreur;
    } finally {
        tx.removeListener('error', noterPerte);
        tx.release(perdue);
    }
}

export async function migrer(
    bd: Bd,
    dossier: string = DOSSIER_MIGRATIONS,
): Promise<string[]> {
    await bd.query(
        'CREATE TABLE IF NOT EXISTS migrations (nom text PRIMARY KEY, appliquee_le timestamptz NOT NULL DEFAULT now())',
    );
    const { rows } = await bd.query<{ nom: string }>(
        'SELECT nom FROM migrations',
    );
    const faites = new Set(rows.map((ligne) => ligne.nom));
    const aFaire = readdirSync(dossier)
        .filter((nom) => nom.endsWith('.sql') && !faites.has(nom))
        .sort();
    for (const nom of aFaire) {
        await transaction(bd, async (tx) => {
            await tx.query(readFileSync(join(dossier, nom), 'utf8'));
            await tx.query('INSERT INTO migrations (nom) VALUES ($1)', [nom]);
        });
    }
    return aFaire;
}
