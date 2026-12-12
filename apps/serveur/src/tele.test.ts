import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
    CSP_CARTES,
    FENETRE_TENTATIVES_MS,
    JUMELAGES_MAX,
    TEMOIN,
    TENTATIVES_MAX,
    jeuxOfferts,
} from './app.ts';
import { type AppEssai, ouvrirAppEssai } from './essais/app.ts';
import { geoFlair, geoFlairRues } from './jeux/geo-flair.ts';
import { genererCodeJumelage, normaliserCode } from './jumelage.ts';

let essai: AppEssai;
let ines: Record<string, string>;

beforeAll(async () => {
    essai = await ouvrirAppEssai();
    ines = await essai.inscrire('Ines', 'admin');
});

afterAll(async () => {
    await essai.fermer();
});

const poster = (
    url: string,
    payload: object,
    cookies: Record<string, string> = {},
) => essai.app.inject({ method: 'POST', url, payload, cookies });

const demander = async () => {
    const reponse = await poster('/api/tele/jumelages', {});
    expect(reponse.statusCode).toBe(201);
    return reponse.json<{ code: string; secret: string; expireLe: string }>();
};

const etat = (secret: string) => poster('/api/tele/jumelages/etat', { secret });

const approuver = (code: string, cookies = ines) =>
    poster('/api/tele/jumelages/approuver', { code }, cookies);

describe('codes', () => {
    it('génère des codes de six caractères sans voyelle ni chiffre ambigu', () => {
        for (let n = 0; n < 50; n++) {
            expect(genererCodeJumelage()).toMatch(
                /^[BCDFGHJKLMNPQRSTVWXZ2-9]{6}$/,
            );
        }
    });

    it('normalise la saisie', () => {
        expect(normaliserCode(' bkt-m4x ')).toBe('BKTM4X');
    });
});

describe('jumelage du téléviseur', () => {
    it('ouvre une session de téléviseur une fois le code approuvé', async () => {
        const { code, secret } = await demander();
        expect((await etat(secret)).json()).toEqual({ etat: 'attente' });

        const formate = `${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase();
        expect((await approuver(formate)).statusCode).toBe(204);

        const approuve = await etat(secret);
        expect(approuve.json()).toEqual({
            etat: 'approuve',
            profil: {
                pseudo: 'Ines',
                courriel: 'Ines@exemple.test',
                role: 'admin',
                appareil: 'tele',
            },
        });
        const temoin = approuve.cookies[0];
        expect(temoin).toMatchObject({ name: TEMOIN, httpOnly: true });

        const tele = { [TEMOIN]: temoin?.value ?? '' };
        const moi = await essai.app.inject({ url: '/api/moi', cookies: tele });
        expect(moi.json()).toMatchObject({ pseudo: 'Ines', appareil: 'tele' });

        expect((await etat(secret)).json()).toEqual({ etat: 'expire' });
    });

    it('ne donne à un téléviseur ni les invitations ni le droit de jumeler', async () => {
        const { code, secret } = await demander();
        await approuver(code);
        const approuve = await etat(secret);
        const tele = { [TEMOIN]: approuve.cookies[0]?.value ?? '' };

        const invitations = await essai.app.inject({
            url: '/api/invitations',
            cookies: tele,
        });
        expect(invitations.statusCode).toBe(403);

        const autre = await demander();
        expect((await approuver(autre.code, tele)).statusCode).toBe(403);
    });

    it('refuse un visiteur anonyme, un code déjà approuvé ou expiré', async () => {
        const { code, secret } = await demander();
        expect((await approuver(code, {})).statusCode).toBe(401);

        expect((await approuver(code)).statusCode).toBe(204);
        expect((await approuver(code)).statusCode).toBe(404);

        const perime = await demander();
        await essai.bd.query(
            "UPDATE jumelages SET expire_le = now() - interval '1 minute' WHERE code = $1",
            [perime.code],
        );
        expect((await approuver(perime.code)).statusCode).toBe(404);
        expect((await etat(perime.secret)).json()).toEqual({ etat: 'expire' });
        expect((await etat(secret)).json()).toMatchObject({ etat: 'approuve' });
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
    });

    it('supprime les demandes expirées à la demande suivante', async () => {
        const perime = await demander();
        await essai.bd.query(
            "UPDATE jumelages SET expire_le = now() - interval '1 minute' WHERE code = $1",
            [perime.code],
        );
        await demander();
        const { rowCount } = await essai.bd.query(
            'SELECT 1 FROM jumelages WHERE code = $1',
            [perime.code],
        );
        expect(rowCount).toBe(0);
    });

    it('limite les essais de code par compte', async () => {
        for (let n = 0; n < TENTATIVES_MAX; n++) {
            expect((await approuver('ZZZZZZ')).statusCode).toBe(404);
        }
        const bloque = await approuver('ZZZZZZ');
        expect(bloque.statusCode).toBe(429);
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
    });

    it('limite les demandes de jumelage par adresse', async () => {
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
        for (let n = 0; n < JUMELAGES_MAX; n++) {
            await demander();
        }
        const refus = await poster('/api/tele/jumelages', {});
        expect(refus.statusCode).toBe(429);
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
    });

    it('refuse un corps invalide', async () => {
        expect((await poster('/api/tele/jumelages/etat', {})).statusCode).toBe(
            400,
        );
        expect(
            (await poster('/api/tele/jumelages/approuver', {}, ines))
                .statusCode,
        ).toBe(400);
    });
});

describe('favoris', () => {
    const appeler = (
        method: 'GET' | 'PUT' | 'DELETE',
        jeu = '',
        cookies = ines,
    ) =>
        essai.app.inject({
            method,
            url: `/api/favoris${jeu && `/${jeu}`}`,
            cookies,
        });

    it('garde les jeux favoris du compte, dans l’ordre où ils ont été choisis', async () => {
        expect((await appeler('GET')).json()).toEqual([]);
        expect((await appeler('PUT', 'havre')).statusCode).toBe(204);
        expect((await appeler('PUT', 'gribouillis')).statusCode).toBe(204);
        expect((await appeler('PUT', 'havre')).statusCode).toBe(204);
        expect((await appeler('GET')).json()).toEqual(['havre', 'gribouillis']);
        expect((await appeler('DELETE', 'havre')).statusCode).toBe(204);
        expect((await appeler('GET')).json()).toEqual(['gribouillis']);
    });

    it('les partage avec le téléviseur jumelé par ce compte', async () => {
        const { code, secret } = await demander();
        await approuver(code);
        const reponse = await etat(secret);
        const temoin = reponse.cookies.find(({ name }) => name === TEMOIN);
        const tele = { [TEMOIN]: temoin?.value ?? '' };
        expect((await appeler('GET', '', tele)).json()).toEqual([
            'gribouillis',
        ]);
        expect((await appeler('PUT', 'nuancier', tele)).statusCode).toBe(204);
        expect((await appeler('GET')).json()).toEqual([
            'gribouillis',
            'nuancier',
        ]);
    });

    it('refuse un jeu inconnu et un visiteur anonyme', async () => {
        expect((await appeler('PUT', 'echecs')).statusCode).toBe(404);
        expect((await appeler('DELETE', 'echecs')).statusCode).toBe(404);
        expect((await appeler('GET', '', {})).statusCode).toBe(401);
        expect((await appeler('PUT', 'havre', {})).statusCode).toBe(401);
    });
});

describe('cartes', () => {
    const lire = (app: AppEssai, url: string, cookies = {}) =>
        app.app.inject({ method: 'GET', url, cookies });

    it('ne change rien sans clé', async () => {
        expect((await lire(essai, '/api/cartes', ines)).json()).toEqual({
            cle: null,
        });
        expect((await lire(essai, '/api/cartes')).statusCode).toBe(401);
        const page = await lire(essai, '/manette');
        expect(page.headers['content-security-policy']).not.toContain('google');
        expect(jeuxOfferts(undefined)).toContain(geoFlair);
    });

    it('avec une clé, ouvre la politique de sécurité des deux pages de jeu seulement', async () => {
        const avecCle = await ouvrirAppEssai({ cleCartes: 'cle-de-cartes' });
        try {
            const lea = await avecCle.inscrire('Lea');
            expect((await lire(avecCle, '/api/cartes', lea)).json()).toEqual({
                cle: 'cle-de-cartes',
            });
            for (const page of ['/manette', '/tele', '/manette?retour=1']) {
                expect(
                    (await lire(avecCle, page)).headers[
                        'content-security-policy'
                    ],
                ).toBe(CSP_CARTES);
            }
            for (const page of ['/connexion', '/', '/api/cartes']) {
                expect(
                    (await lire(avecCle, page)).headers[
                        'content-security-policy'
                    ],
                ).not.toContain('google');
            }
            const offerts = jeuxOfferts('cle-de-cartes');
            expect(offerts).toContain(geoFlairRues);
            expect(offerts).not.toContain(geoFlair);
            expect(offerts).toHaveLength(jeuxOfferts(undefined).length);
        } finally {
            await avecCle.fermer();
        }
    });
});
