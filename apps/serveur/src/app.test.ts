import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PAGES_CLIENT, creerApp } from './app.ts';
import { type AppEssai, ouvrirAppEssai } from './essais/app.ts';
import { ouvrirBdEssai } from './essais/bd.ts';

let essai: AppEssai;

beforeAll(async () => {
    essai = await ouvrirAppEssai();
});

afterAll(async () => {
    await essai.fermer();
});

describe('santé', () => {
    it('répond ok sur /up quand la base répond', async () => {
        const reponse = await essai.app.inject({ url: '/up' });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.json()).toEqual({ etat: 'ok' });
    });

    it('répond 503 quand la base est injoignable', async () => {
        const base = await ouvrirBdEssai();
        const app = await creerApp({
            dossierWeb: essai.dossierWeb,
            bd: base.bd,
        });
        await base.bd.end();
        const reponse = await app.inject({ url: '/up' });
        expect(reponse.statusCode).toBe(503);
        expect(reponse.json()).toEqual({ etat: 'bd_injoignable' });
        await app.close();
        await base.fermer();
    });
});

describe('client web', () => {
    it("sert l'accueil sans mise en cache", async () => {
        const reponse = await essai.app.inject({ url: '/' });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.body).toContain('accueil');
        expect(reponse.headers['cache-control']).toBe('no-cache');
    });

    it.each(PAGES_CLIENT)('sert le client sur %s', async (page) => {
        const reponse = await essai.app.inject({ url: page });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.body).toContain('accueil');
        expect(reponse.headers['cache-control']).toBe('no-cache');
    });

    it('met en cache longtemps les fichiers à empreinte', async () => {
        const reponse = await essai.app.inject({
            url: '/assets/app-abc123.js',
        });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.headers['cache-control']).toBe(
            'public, max-age=31536000, immutable',
        );
    });

    it('ne confond pas un dossier parent nommé assets', async () => {
        const parent = mkdtempSync(join(tmpdir(), 'games-web-'));
        const dossier = join(parent, 'assets', 'web');
        mkdirSync(dossier, { recursive: true });
        writeFileSync(join(dossier, 'index.html'), '<h1>accueil</h1>');
        const autre = await creerApp({ dossierWeb: dossier, bd: essai.bd });
        try {
            const reponse = await autre.inject({ url: '/' });
            expect(reponse.headers['cache-control']).toBe('no-cache');
        } finally {
            await autre.close();
            rmSync(parent, { recursive: true });
        }
    });

    it('sert le fichier qui relie le site à l’application Android', async () => {
        const reponse = await essai.app.inject({
            url: '/.well-known/assetlinks.json',
        });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.headers['content-type']).toContain('application/json');
        expect(reponse.json()).toEqual([]);
    });

    it('répond 404 pour un chemin inconnu', async () => {
        const reponse = await essai.app.inject({ url: '/inconnu' });
        expect(reponse.statusCode).toBe(404);
    });
});

describe('en-têtes de sécurité', () => {
    it.each(['/up', '/', '/tele', '/inconnu', '/api/moi'])(
        'couvrent aussi %s',
        async (url) => {
            const { headers } = await essai.app.inject({ url });
            expect(headers['content-security-policy']).toContain(
                "default-src 'self'",
            );
            expect(headers['content-security-policy']).not.toContain('unsafe');
            expect(headers['x-content-type-options']).toBe('nosniff');
            expect(headers['x-frame-options']).toBe('DENY');
            expect(headers['x-robots-tag']).toBe('noindex, nofollow');
            expect(headers['referrer-policy']).toBe(
                'strict-origin-when-cross-origin',
            );
            expect(headers['cross-origin-opener-policy']).toBe('same-origin');
            expect(headers['permissions-policy']).toContain('camera=()');
        },
    );

    it("n'envoie HSTS qu'en HTTPS", async () => {
        const enClair = await essai.app.inject({ url: '/up' });
        expect(enClair.headers['strict-transport-security']).toBeUndefined();

        const chiffre = await essai.app.inject({
            url: '/up',
            headers: { 'x-forwarded-proto': 'https' },
        });
        expect(chiffre.headers['strict-transport-security']).toBe(
            'max-age=31536000; includeSubDomains',
        );
    });
});

describe("contrôle de l'origine", () => {
    const deconnecter = (origine?: string) =>
        essai.app.inject({
            method: 'POST',
            url: '/api/deconnexion',
            headers: {
                host: 'games.exemple.test',
                ...(origine === undefined ? {} : { origin: origine }),
            },
        });

    it('accepte une requête sans en-tête Origin', async () => {
        expect((await deconnecter()).statusCode).toBe(204);
    });

    it('accepte la même origine', async () => {
        const reponse = await deconnecter('https://games.exemple.test');
        expect(reponse.statusCode).toBe(204);
    });

    it.each(['https://ailleurs.exemple.test', 'null'])(
        "refuse l'origine %s",
        async (origine) => {
            const reponse = await deconnecter(origine);
            expect(reponse.statusCode).toBe(403);
            expect(reponse.json()).toEqual({ erreur: 'origine' });
        },
    );

    it("ne contrôle pas l'origine des lectures", async () => {
        const reponse = await essai.app.inject({
            url: '/up',
            headers: { origin: 'https://ailleurs.exemple.test' },
        });
        expect(reponse.statusCode).toBe(200);
    });
});
