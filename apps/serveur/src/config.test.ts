import { describe, expect, it } from 'vitest';
import { lireConfig } from './config.ts';

const DATABASE_URL = 'postgres://games:secret@bd:5432/games';

describe('lireConfig', () => {
    it('applique les valeurs par défaut', () => {
        const config = lireConfig({ DATABASE_URL });
        expect(config.hote).toBe('0.0.0.0');
        expect(config.port).toBe(8080);
        expect(config.urlBd).toBe(DATABASE_URL);
        expect(config.urlPublique).toBe('http://localhost:8080');
        expect(config.cleArbitre).toBeUndefined();
        expect(config.cleCartes).toBeUndefined();
        expect(
            lireConfig({ DATABASE_URL, ANTHROPIC_API_KEY: '' }).cleArbitre,
        ).toBeUndefined();
        expect(config.dossierWeb.replaceAll('\\', '/')).toMatch(
            /apps\/web\/dist$/,
        );
    });

    it("lit l'environnement", () => {
        expect(
            lireConfig({
                DATABASE_URL,
                HOTE: '127.0.0.1',
                PORT: '9000',
                DOSSIER_WEB: '/web',
                URL_PUBLIQUE: 'https://games.exemple.test',
                ANTHROPIC_API_KEY: 'cle-d-essai',
                GOOGLE_MAPS_CLE: 'cle-de-cartes',
            }),
        ).toEqual({
            hote: '127.0.0.1',
            port: 9000,
            dossierWeb: '/web',
            urlBd: DATABASE_URL,
            urlPublique: 'https://games.exemple.test',
            cleArbitre: 'cle-d-essai',
            cleCartes: 'cle-de-cartes',
        });
    });

    it('traite un PORT vide comme absent', () => {
        expect(lireConfig({ DATABASE_URL, PORT: '' }).port).toBe(8080);
    });

    it.each(['abc', '-1', '0', '70000', '80.5'])(
        'refuse le port %s',
        (port) => {
            expect(() => lireConfig({ DATABASE_URL, PORT: port })).toThrow(
                'PORT invalide',
            );
        },
    );

    it.each([{}, { DATABASE_URL: '' }])(
        'exige DATABASE_URL (%j)',
        (env: Record<string, string>) => {
            expect(() => lireConfig(env)).toThrow('DATABASE_URL manquant');
        },
    );
});
