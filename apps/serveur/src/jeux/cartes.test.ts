import { describe, expect, it } from 'vitest';
import { creerPaquet, lireIdentifiants, melanger } from './cartes.ts';
import { ALEA_REEL } from './jeu.ts';

describe('paquet', () => {
    it('contient 52 cartes distinctes, 13 par couleur', () => {
        const paquet = creerPaquet();
        expect(paquet).toHaveLength(52);
        expect(new Set(paquet.map((carte) => carte.id)).size).toBe(52);
        expect(paquet.filter((carte) => carte.couleur === 'C')).toHaveLength(
            13,
        );
        expect(paquet[0]).toEqual({ id: '1P', valeur: 1, couleur: 'P' });
        expect(paquet[51]).toEqual({ id: '13T', valeur: 13, couleur: 'T' });
    });
});

describe('mélanger', () => {
    it('suit le hasard fourni sans toucher au tableau reçu', () => {
        const depart = ['a', 'b', 'c', 'd'];
        expect(melanger(depart, { entier: () => 0 })).toEqual([
            'b',
            'c',
            'd',
            'a',
        ]);
        expect(depart).toEqual(['a', 'b', 'c', 'd']);
    });

    it('garde toutes les cartes', () => {
        const melange = melanger(creerPaquet(), ALEA_REEL);
        expect(new Set(melange.map((carte) => carte.id)).size).toBe(52);
    });
});

describe('lireIdentifiants', () => {
    it("n'accepte qu'une liste de textes distincts", () => {
        expect(lireIdentifiants(['3P', '3C'])).toEqual(['3P', '3C']);
        expect(lireIdentifiants([])).toEqual([]);
        expect(lireIdentifiants('3P')).toBeNull();
        expect(lireIdentifiants(['3P', 4])).toBeNull();
        expect(lireIdentifiants(['3P', '3P'])).toBeNull();
        expect(lireIdentifiants(undefined)).toBeNull();
    });
});
