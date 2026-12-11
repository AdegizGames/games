import { describe, expect, it } from 'vitest';
import { lireConfig } from './config.ts';

describe('lireConfig', () => {
    it('applique les valeurs par défaut', () => {
        const config = lireConfig({});
        expect(config.hote).toBe('0.0.0.0');
        expect(config.port).toBe(8080);
        expect(config.dossierWeb.replaceAll('\\', '/')).toMatch(
            /apps\/web\/dist$/,
        );
    });

    it("lit l'environnement", () => {
        expect(
            lireConfig({
                HOTE: '127.0.0.1',
                PORT: '9000',
                DOSSIER_WEB: '/web',
            }),
        ).toEqual({ hote: '127.0.0.1', port: 9000, dossierWeb: '/web' });
    });

    it('traite un PORT vide comme absent', () => {
        expect(lireConfig({ PORT: '' }).port).toBe(8080);
    });

    it.each(['abc', '-1', '0', '70000', '80.5'])(
        'refuse le port %s',
        (port) => {
            expect(() => lireConfig({ PORT: port })).toThrow('PORT invalide');
        },
    );
});
