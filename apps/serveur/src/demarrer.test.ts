import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { demarrer } from './demarrer.ts';

it('écoute sur le port demandé et répond', async () => {
    const dossierWeb = mkdtempSync(join(tmpdir(), 'games-web-'));
    writeFileSync(join(dossierWeb, 'index.html'), '<h1>accueil</h1>');
    const app = await demarrer({ hote: '127.0.0.1', port: 0, dossierWeb });
    try {
        const { port } = app.server.address() as AddressInfo;
        const reponse = await fetch(`http://127.0.0.1:${String(port)}/up`);
        expect(reponse.status).toBe(200);
        expect(await reponse.json()).toEqual({ etat: 'ok' });
    } finally {
        await app.close();
        rmSync(dossierWeb, { recursive: true });
    }
});
