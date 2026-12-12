import { rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Config } from './config.ts';
import { demarrer } from './demarrer.ts';
import { creerDossierWeb } from './essais/app.ts';
import { type BdEssai, ouvrirBdEssai } from './essais/bd.ts';

let base: BdEssai;
let config: Config;

beforeAll(async () => {
    base = await ouvrirBdEssai({ migrer: false });
    config = {
        hote: '127.0.0.1',
        port: 0,
        dossierWeb: creerDossierWeb(),
        urlBd: base.url,
        urlPublique: 'http://localhost',
        cleArbitre: undefined,
        cleCartes: undefined,
    };
});

afterAll(async () => {
    await base.fermer();
    rmSync(config.dossierWeb, { recursive: true });
});

it('migre la base, écoute et répond', async () => {
    const app = await demarrer(config);
    try {
        const { port } = app.server.address() as AddressInfo;
        const reponse = await fetch(`http://127.0.0.1:${String(port)}/up`);
        expect(reponse.status).toBe(200);
        expect(await reponse.json()).toEqual({ etat: 'ok' });
        const { rowCount } = await base.bd.query('SELECT 1 FROM comptes');
        expect(rowCount).toBe(0);
    } finally {
        await app.close();
    }
});

it('échoue proprement si le port est déjà pris', async () => {
    const app = await demarrer(config);
    try {
        const { port } = app.server.address() as AddressInfo;
        await expect(demarrer({ ...config, port })).rejects.toThrow(
            'EADDRINUSE',
        );
    } finally {
        await app.close();
    }
});
