import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PAGES_CLIENT, creerApp } from './app.ts';

let dossierWeb: string;
let app: FastifyInstance;

beforeAll(async () => {
    dossierWeb = mkdtempSync(join(tmpdir(), 'games-web-'));
    writeFileSync(join(dossierWeb, 'index.html'), '<h1>accueil</h1>');
    mkdirSync(join(dossierWeb, 'assets'));
    writeFileSync(join(dossierWeb, 'assets', 'app-abc123.js'), 'export {};');
    app = await creerApp({ dossierWeb });
});

afterAll(async () => {
    await app.close();
    rmSync(dossierWeb, { recursive: true });
});

describe('santé', () => {
    it('répond ok sur /up', async () => {
        const reponse = await app.inject({ url: '/up' });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.json()).toEqual({ etat: 'ok' });
    });
});

describe('client web', () => {
    it("sert l'accueil sans mise en cache", async () => {
        const reponse = await app.inject({ url: '/' });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.body).toContain('accueil');
        expect(reponse.headers['cache-control']).toBe('no-cache');
    });

    it.each(PAGES_CLIENT)('sert le client sur %s', async (page) => {
        const reponse = await app.inject({ url: page });
        expect(reponse.statusCode).toBe(200);
        expect(reponse.body).toContain('accueil');
        expect(reponse.headers['cache-control']).toBe('no-cache');
    });

    it('met en cache longtemps les fichiers à empreinte', async () => {
        const reponse = await app.inject({ url: '/assets/app-abc123.js' });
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
        const autre = await creerApp({ dossierWeb: dossier });
        try {
            const reponse = await autre.inject({ url: '/' });
            expect(reponse.headers['cache-control']).toBe('no-cache');
        } finally {
            await autre.close();
            rmSync(parent, { recursive: true });
        }
    });

    it('répond 404 pour un chemin inconnu', async () => {
        const reponse = await app.inject({ url: '/inconnu' });
        expect(reponse.statusCode).toBe(404);
    });
});

describe('en-têtes de sécurité', () => {
    it.each(['/up', '/', '/tele', '/inconnu'])(
        'couvrent aussi %s',
        async (url) => {
            const { headers } = await app.inject({ url });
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
        const enClair = await app.inject({ url: '/up' });
        expect(enClair.headers['strict-transport-security']).toBeUndefined();

        const chiffre = await app.inject({
            url: '/up',
            headers: { 'x-forwarded-proto': 'https' },
        });
        expect(chiffre.headers['strict-transport-security']).toBe(
            'max-age=31536000; includeSubDomains',
        );
    });
});
