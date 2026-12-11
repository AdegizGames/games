import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { migrer, transaction } from './bd.ts';
import { type BdEssai, ouvrirBdEssai } from './essais/bd.ts';

let base: BdEssai;

beforeAll(async () => {
    base = await ouvrirBdEssai({ migrer: false });
});

afterAll(async () => {
    await base.fermer();
});

describe('migrer', () => {
    it('applique chaque migration une seule fois', async () => {
        const appliquees = await migrer(base.bd);
        expect(appliquees[0]).toBe('001_comptes.sql');
        expect(appliquees).toEqual([...appliquees].sort());
        expect(await migrer(base.bd)).toEqual([]);
        const { rowCount } = await base.bd.query('SELECT 1 FROM comptes');
        expect(rowCount).toBe(0);
    });

    it("annule entièrement une migration qui échoue et ignore ce qui n'est pas du SQL", async () => {
        const dossier = mkdtempSync(join(tmpdir(), 'games-migrations-'));
        writeFileSync(join(dossier, 'notes.txt'), 'pas une migration');
        writeFileSync(
            join(dossier, '900_cassee.sql'),
            'CREATE TABLE a_moitie (id int); SELECT fonction_inexistante();',
        );
        try {
            await expect(migrer(base.bd, dossier)).rejects.toThrow(
                'fonction_inexistante',
            );
            const table = await base.bd.query(
                "SELECT to_regclass('a_moitie') AS nom",
            );
            expect(table.rows[0]).toEqual({ nom: null });
            const trace = await base.bd.query(
                "SELECT 1 FROM migrations WHERE nom = '900_cassee.sql'",
            );
            expect(trace.rowCount).toBe(0);
        } finally {
            rmSync(dossier, { recursive: true });
        }
    });
});

describe('transaction', () => {
    it('rend la valeur du travail', async () => {
        const valeur = await transaction(base.bd, async (tx) => {
            const { rows } = await tx.query<{ n: number }>('SELECT 2 AS n');
            return rows[0]?.n;
        });
        expect(valeur).toBe(2);
    });
});

describe('connexion perdue', () => {
    it('écarte le client quand la connexion tombe en pleine transaction', async () => {
        const journal = vi.spyOn(console, 'error').mockReturnValue();
        await expect(
            transaction(base.bd, (tx) =>
                tx.query('SELECT pg_terminate_backend(pg_backend_pid())'),
            ),
        ).rejects.toThrow();
        const { rows } = await base.bd.query<{ n: number }>('SELECT 1 AS n');
        expect(rows[0]?.n).toBe(1);
        journal.mockRestore();
    });

    it('survit à la perte d’une connexion inactive et la journalise', async () => {
        const journal = vi.spyOn(console, 'error').mockReturnValue();
        const { rows } = await base.bd.query<{ pid: number }>(
            'SELECT pg_backend_pid() AS pid',
        );
        const autre = await ouvrirBdEssai({ migrer: false });
        await autre.bd.query('SELECT pg_terminate_backend($1)', [rows[0]?.pid]);
        await autre.fermer();
        await vi.waitFor(() => {
            expect(journal).toHaveBeenCalledWith(
                'Connexion PostgreSQL perdue :',
                expect.any(String),
            );
        });
        const apres = await base.bd.query<{ n: number }>('SELECT 1 AS n');
        expect(apres.rows[0]?.n).toBe(1);
        journal.mockRestore();
    });
});
