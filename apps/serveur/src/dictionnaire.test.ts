import { describe, expect, it } from 'vitest';
import { estUnMot, motsCourants, normaliserMot } from './dictionnaire.ts';

describe('dictionnaire', () => {
    it('met les mots en majuscules sans accents ni ligatures', () => {
        expect(normaliserMot('  élève ')).toBe('ELEVE');
        expect(normaliserMot('cœur')).toBe('COEUR');
        expect(normaliserMot('Œuf')).toBe('OEUF');
        expect(normaliserMot('ex æquo')).toBe('EX AEQUO');
        expect(normaliserMot('Æther')).toBe('AETHER');
    });

    it('reconnaît les mots français, formes fléchies comprises', () => {
        for (const mot of ['POMME', 'CHEVAUX', 'MANGEAIT', 'OEUF', 'ETE']) {
            expect(estUnMot(mot)).toBe(true);
        }
        expect(estUnMot('XQZTV')).toBe(false);
        expect(estUnMot('pomme')).toBe(false);
    });

    it('propose des mots courants de la longueur demandée', () => {
        for (const longueur of [4, 5, 6, 7, 8]) {
            const mots = motsCourants(longueur);
            expect(mots.length).toBeGreaterThan(400);
            expect(mots.every((mot) => mot.length === longueur)).toBe(true);
            expect(mots.every(estUnMot)).toBe(true);
        }
        expect(motsCourants(5)).toContain('POMME');
        expect(motsCourants(3)).toEqual([]);
    });
});
