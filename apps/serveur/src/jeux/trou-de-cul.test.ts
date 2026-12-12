import { describe, expect, it } from 'vitest';
import type { Carte, Couleur } from './cartes.ts';
import { type Alea, lireReglages } from './jeu.ts';
import {
    type EtatTrou,
    MANCHES,
    force,
    trouDeCul as jeu,
} from './trou-de-cul.ts';

const ALEA_FIXE: Alea = { entier: () => 0 };

function c(id: string): Carte {
    return {
        id,
        valeur: Number(id.slice(0, -1)),
        couleur: id.slice(-1) as Couleur,
    };
}

function etatDe(surcharge: Partial<EtatTrou> = {}): EtatTrou {
    return {
        regles: lireReglages(jeu.options, null),
        ordre: ['a', 'b', 'c'],
        mains: {
            a: [c('3P'), c('5P'), c('5C'), c('2P')],
            b: [c('4P'), c('6P'), c('6C'), c('9P')],
            c: [c('7P'), c('8P'), c('8C'), c('1P')],
        },
        manche: 1,
        phase: 'jeu',
        pli: null,
        passes: [],
        tour: 'a',
        sortis: [],
        rangs: [],
        points: { a: 0, b: 0, c: 0 },
        dons: [],
        dernier: null,
        ...surcharge,
    };
}

function suite(etat: EtatTrou, joueur: string, coup: unknown): EtatTrou {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    if ('erreur' in tour) {
        throw new Error(`Refus inattendu : ${tour.erreur}`);
    }
    return tour.etat as EtatTrou;
}

function refus(etat: EtatTrou, joueur: string, coup: unknown): string | null {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    return 'erreur' in tour ? tour.erreur : null;
}

const jouer = (...cartes: string[]) => ({ type: 'jouer', cartes });
const PASSER = { type: 'passer' };

describe('force des cartes', () => {
    it("monte du 3 à l'as, le 2 au-dessus de tout", () => {
        const forces = ['3P', '10P', '11P', '12P', '13P', '1P', '2P'].map(
            (id) => force(c(id)),
        );
        expect(forces).toEqual([3, 10, 11, 12, 13, 14, 15]);
    });
});

describe('première manche', () => {
    it('tire les rôles au sort et commence par les échanges', () => {
        const etat = jeu.creer(['a', 'b', 'c', 'd'], ALEA_FIXE) as EtatTrou;
        expect([...etat.rangs].sort()).toEqual(['a', 'b', 'c', 'd']);
        const [president, vice, secretaire, trou] = etat.rangs as [
            string,
            string,
            string,
            string,
        ];
        expect(etat.phase).toBe('echange');
        expect(etat.tour).toBe(president);
        expect(jeu.attendus(etat)).toEqual([president, vice]);
        expect(etat.mains[president]).toHaveLength(15);
        expect(etat.mains[vice]).toHaveLength(14);
        expect(etat.mains[secretaire]).toHaveLength(12);
        expect(etat.mains[trou]).toHaveLength(11);
        expect(jeu.classement(etat)).toBeNull();
        const main = etat.mains.a as Carte[];
        expect(main.map(force)).toEqual(
            [...main.map(force)].sort((x, y) => x - y),
        );
    });

    it('donne toutes les cartes, même quand le paquet ne se partage pas', () => {
        const etat = jeu.creer(['a', 'b', 'c'], ALEA_FIXE) as EtatTrou;
        expect(
            Object.values(etat.mains).reduce(
                (total, main) => total + main.length,
                0,
            ),
        ).toBe(52);
        expect(etat.dons).toHaveLength(1);
    });

    it('laisse commencer le 3 de trèfle quand on joue seul', () => {
        const etat = jeu.creer(['a'], ALEA_FIXE) as EtatTrou;
        expect(etat.rangs).toEqual([]);
        expect(etat.phase).toBe('jeu');
        expect(etat.tour).toBe('a');
    });
});

describe('jouer un pli', () => {
    it('refuse les coups hors tour ou mal formés', () => {
        const etat = etatDe();
        expect(refus(etat, 'b', jouer('4P'))).toBe('pas_ton_tour');
        expect(refus(etat, 'a', PASSER)).toBe('coup_invalide');
        expect(refus(etat, 'a', { type: 'danser' })).toBe('coup_invalide');
        expect(refus(etat, 'a', jouer())).toBe('coup_invalide');
        expect(refus(etat, 'a', jouer('9P'))).toBe('coup_invalide');
        expect(refus(etat, 'a', jouer('3P', '5P'))).toBe('coup_invalide');
        expect(refus(etat, 'a', jouer('5P', '5P'))).toBe('coup_invalide');
        expect(refus(etat, 'a', { type: 'jouer', cartes: '3P' })).toBe(
            'coup_invalide',
        );
    });

    it('exige le même nombre de cartes, plus fortes', () => {
        const ouvert = suite(etatDe(), 'a', jouer('5P'));
        expect(ouvert.pli).toEqual({ cartes: [c('5P')], force: 5, par: 'a' });
        expect(ouvert.tour).toBe('b');
        expect(ouvert.dernier).toEqual({ joueur: 'a', action: 'joue' });
        expect(refus(ouvert, 'b', jouer('4P'))).toBe('coup_invalide');
        expect(refus(ouvert, 'b', jouer('6P', '6C'))).toBe('coup_invalide');
        expect(suite(ouvert, 'b', jouer('6P')).tour).toBe('c');

        const paire = suite(etatDe(), 'a', jouer('5P', '5C'));
        expect(refus(paire, 'b', jouer('9P'))).toBe('coup_invalide');
        const egal = etatDe({
            mains: {
                a: [c('5P')],
                b: [c('5C'), c('9P')],
                c: [c('7P'), c('8P')],
            },
        });
        expect(refus(suite(egal, 'a', jouer('5P')), 'b', jouer('5C'))).toBe(
            'coup_invalide',
        );
        expect(suite(paire, 'b', jouer('6P', '6C')).pli?.force).toBe(6);
    });

    it('rend la main au dernier qui a joué quand tous les autres passent', () => {
        let etat = suite(etatDe(), 'a', jouer('5P'));
        etat = suite(etat, 'b', jouer('9P'));
        etat = suite(etat, 'c', PASSER);
        expect(etat.passes).toEqual(['c']);
        expect(etat.tour).toBe('a');
        expect(etat.dernier).toEqual({ joueur: 'c', action: 'passe' });
        etat = suite(etat, 'a', PASSER);
        expect(etat.pli).toBeNull();
        expect(etat.passes).toEqual([]);
        expect(etat.tour).toBe('b');
    });

    it('saute un joueur qui a passé plus tôt dans le pli', () => {
        let etat = suite(etatDe(), 'a', jouer('3P'));
        etat = suite(etat, 'b', PASSER);
        etat = suite(etat, 'c', jouer('7P'));
        expect(etat.tour).toBe('a');
        etat = suite(etat, 'a', PASSER);
        expect(etat.tour).toBe('c');
        expect(etat.pli).toBeNull();
    });

    it('nettoie la table avec un 2 : le même joueur rejoue', () => {
        let etat = suite(etatDe(), 'a', jouer('5P'));
        etat = suite(etat, 'b', jouer('6P'));
        etat = suite(etat, 'c', jouer('8P'));
        etat = suite(etat, 'a', jouer('2P'));
        expect(etat.pli).toBeNull();
        expect(etat.passes).toEqual([]);
        expect(etat.tour).toBe('a');
        expect(etat.dernier).toEqual({ joueur: 'a', action: 'nettoie' });
    });
});

describe('sortir', () => {
    it('passe la main au suivant quand le gagnant du pli est sorti', () => {
        const depart = etatDe({
            ordre: ['a', 'b', 'c', 'd'],
            mains: {
                a: [c('9P')],
                b: [c('4P'), c('6P')],
                c: [c('7P'), c('8P')],
                d: [c('3C'), c('3K')],
            },
            points: { a: 0, b: 0, c: 0, d: 0 },
        });
        let etat = suite(depart, 'a', jouer('9P'));
        expect(etat.sortis).toEqual(['a']);
        etat = suite(etat, 'b', PASSER);
        etat = suite(etat, 'c', PASSER);
        etat = suite(etat, 'd', PASSER);
        expect(etat.pli).toBeNull();
        expect(etat.tour).toBe('b');
    });

    it('passe la main au suivant quand on sort sur un 2', () => {
        const depart = etatDe({
            mains: {
                a: [c('2P')],
                b: [c('4P'), c('6P')],
                c: [c('7P'), c('8P')],
            },
        });
        const etat = suite(depart, 'a', jouer('2P'));
        expect(etat.sortis).toEqual(['a']);
        expect(etat.tour).toBe('b');
        expect(etat.pli).toBeNull();
    });
});

describe('fin de manche et échange', () => {
    function mancheFinie(joueurs: string[]): EtatTrou {
        const mains = Object.fromEntries(
            joueurs.map((joueur, rang) => [
                joueur,
                rang === joueurs.length - 1
                    ? [c('13P'), c('13C')]
                    : [c(`${String(rang + 3)}P`)],
            ]),
        );
        let etat = etatDe({
            ordre: joueurs,
            mains,
            points: Object.fromEntries(joueurs.map((joueur) => [joueur, 0])),
            tour: joueurs[0] as string,
        });
        for (const joueur of joueurs.slice(0, -1)) {
            etat = suite(
                etat,
                joueur,
                jouer(`${String(joueurs.indexOf(joueur) + 3)}P`),
            );
        }
        return etat;
    }

    it('classe les joueurs, compte les points et redistribue', () => {
        const etat = mancheFinie(['a', 'b', 'c', 'd']);
        expect(etat.manche).toBe(2);
        expect(etat.rangs).toEqual(['a', 'b', 'c', 'd']);
        expect(etat.points).toEqual({ a: 3, b: 2, c: 1, d: 0 });
        expect(etat.phase).toBe('echange');
        expect(etat.sortis).toEqual([]);
        expect(etat.dernier).toEqual({ joueur: 'c', action: 'joue' });
    });

    it('fait donner au trou ses 2 meilleures cartes et au vice-trou sa meilleure', () => {
        const etat = mancheFinie(['a', 'b', 'c', 'd']);
        expect(Object.values(etat.mains).map((main) => main.length)).toEqual([
            15, 14, 12, 11,
        ]);
        expect(etat.dons).toEqual([
            { de: 'a', vers: 'd', nombre: 2 },
            { de: 'b', vers: 'c', nombre: 1 },
        ]);
        expect(jeu.attendus(etat)).toEqual(['a', 'b']);
        const plusForteDuTrou = Math.max(
            ...(etat.mains.d as Carte[]).map(force),
        );
        const recues = (etat.mains.a as Carte[])
            .map(force)
            .sort((x, y) => y - x);
        expect(recues[1]).toBeGreaterThanOrEqual(plusForteDuTrou);
    });

    it('laisse le président et le vice rendre les cartes de leur choix', () => {
        let etat = mancheFinie(['a', 'b', 'c', 'd']);
        const [premiere, seconde] = etat.mains.a as [Carte, Carte];
        const donner = (...cartes: string[]) => ({ type: 'donner', cartes });

        expect(refus(etat, 'c', donner('3P'))).toBe('pas_ton_tour');
        expect(refus(etat, 'a', jouer(premiere.id, seconde.id))).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', donner(premiere.id))).toBe('coup_invalide');
        expect(refus(etat, 'a', donner(premiere.id, 'inconnue'))).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', { type: 'donner' })).toBe('coup_invalide');

        etat = suite(etat, 'a', donner(premiere.id, seconde.id));
        expect(etat.phase).toBe('echange');
        expect(etat.mains.a).toHaveLength(13);
        expect(etat.mains.d).toHaveLength(13);
        expect(etat.mains.d).toContainEqual(premiere);
        expect(etat.dernier).toEqual({ joueur: 'a', action: 'donne' });
        expect(jeu.attendus(etat)).toEqual(['b']);

        etat = suite(etat, 'b', donner((etat.mains.b as [Carte])[0].id));
        expect(etat.phase).toBe('jeu');
        expect(etat.tour).toBe('a');
        expect(jeu.attendus(etat)).toEqual(['a']);
    });

    it("n'échange qu'une carte entre président et trou à trois joueurs", () => {
        const etat = mancheFinie(['a', 'b', 'c']);
        expect(etat.dons).toEqual([{ de: 'a', vers: 'c', nombre: 1 }]);
        expect(Object.values(etat.mains).map((main) => main.length)).toEqual([
            19, 17, 16,
        ]);
    });

    it('termine après la dernière manche et départage par la dernière manche', () => {
        const depart = etatDe({
            manche: MANCHES,
            mains: { a: [c('3P')], b: [c('4P')], c: [c('13P'), c('13C')] },
            points: { a: 1, b: 2, c: 4 },
            rangs: ['c', 'b', 'a'],
        });
        const etat = suite(suite(depart, 'a', jouer('3P')), 'b', jouer('4P'));
        expect(etat.phase).toBe('fini');
        expect(etat.points).toEqual({ a: 3, b: 3, c: 4 });
        expect(etat.rangs).toEqual(['a', 'b', 'c']);
        expect(jeu.classement(etat)).toEqual(['c', 'a', 'b']);
        expect(jeu.attendus(etat)).toEqual([]);
        expect(refus(etat, 'c', jouer('13P'))).toBe('partie_terminee');
    });
});

describe('vues', () => {
    it('montre les tailles des mains à tous, la main à son seul joueur', () => {
        const etat = suite(etatDe(), 'a', jouer('5P', '5C'));
        expect(jeu.vuePublique(etat)).toEqual({
            manche: 1,
            manches: MANCHES,
            phase: 'jeu',
            pli: { cartes: [c('5P'), c('5C')], force: 5, par: 'a' },
            passes: [],
            tour: 'b',
            sortis: [],
            rangs: [],
            points: { a: 0, b: 0, c: 0 },
            tailles: { a: 2, b: 4, c: 4 },
            dons: [],
            dernier: { joueur: 'a', action: 'joue' },
        });
        expect(jeu.vuePrivee(etat, 'a')).toEqual({
            main: [c('3P'), c('2P')],
        });
        expect(jeu.vuePrivee(etat, 'inconnu')).toEqual({ main: [] });
    });
});

describe('coup automatique', () => {
    it('ouvre avec sa plus petite carte, sinon passe', () => {
        const etat = etatDe();
        expect(jeu.coupAutomatique?.(etat, 'a')).toEqual(jouer('3P'));
        const ouvert = suite(etat, 'a', jouer('3P'));
        expect(jeu.coupAutomatique?.(ouvert, 'b')).toEqual(PASSER);
        const sansCartes = etatDe({ mains: { ...etat.mains, a: [] } });
        expect(jeu.coupAutomatique?.(sansCartes, 'a')).toEqual({
            type: 'jouer',
            cartes: [undefined],
        });
    });

    it("rend ses plus petites cartes pendant l'échange", () => {
        const etat = etatDe({
            phase: 'echange',
            dons: [{ de: 'a', vers: 'c', nombre: 2 }],
        });
        expect(jeu.coupAutomatique?.(etat, 'a')).toEqual({
            type: 'donner',
            cartes: ['3P', '5P'],
        });
        expect(jeu.coupAutomatique?.(etat, 'b')).toMatchObject({
            type: 'donner',
        });
    });
});

describe('réglages de la partie', () => {
    it('propose des choix dont celui par défaut', () => {
        for (const option of jeu.options ?? []) {
            expect(option.choix.map((choix) => choix.valeur)).toContain(
                option.defaut,
            );
        }
        expect(lireReglages(jeu.options, null)).toEqual(
            Object.fromEntries(
                (jeu.options ?? []).map((option) => [option.id, option.defaut]),
            ),
        );
    });

    it('retient les réglages choisis au lancement', () => {
        const reglages = { manches: 1 };
        const etat = jeu.creer(
            ['a', 'b', 'c', 'd', 'e'].slice(0, jeu.joueursMin),
            { entier: () => 0 },
            reglages,
        ) as { regles: unknown };
        expect(etat.regles).toEqual(reglages);
    });
});
