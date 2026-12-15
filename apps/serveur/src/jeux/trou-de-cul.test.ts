import { describe, expect, it } from 'vitest';
import type { Couleur } from './cartes.ts';
import { type Alea, lireReglages } from './jeu.ts';
import {
    type CarteTrou,
    type EtatTrou,
    MANCHES,
    creerPaquetTrou,
    force,
    trouDeCul as jeu,
    lirePose,
} from './trou-de-cul.ts';

const ALEA_FIXE: Alea = { entier: () => 0 };

function c(id: string): CarteTrou {
    return id.startsWith('J')
        ? { id, valeur: 0, couleur: null }
        : {
              id,
              valeur: Number(id.slice(0, -1)),
              couleur: id.slice(-1) as Couleur,
          };
}

function etatDe(surcharge: Partial<EtatTrou> = {}): EtatTrou {
    const ordre = surcharge.ordre ?? ['a', 'b', 'c'];
    return {
        regles: lireReglages(jeu.options, null),
        ordre,
        table: ordre,
        mains: {
            a: [c('3P'), c('5P'), c('5C'), c('2P')],
            b: [c('4P'), c('6P'), c('6C'), c('9P')],
            c: [c('7P'), c('8P'), c('8C'), c('1P')],
        },
        manche: 1,
        phase: 'jeu',
        pli: null,
        passes: [],
        aJouer: [],
        tour: 'a',
        sortis: [],
        rangs: [],
        points: Object.fromEntries(ordre.map((joueur) => [joueur, 0])),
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

describe('cartes', () => {
    it("monte du 3 à l'as, puis le 2, puis le joker", () => {
        const forces = ['3P', '10P', '11P', '12P', '13P', '1P', '2P', 'J1'].map(
            (id) => force(c(id)),
        );
        expect(forces).toEqual([3, 10, 11, 12, 13, 14, 15, 16]);
    });

    it('joue avec un paquet classique et ses deux jokers', () => {
        const paquet = creerPaquetTrou();
        expect(paquet).toHaveLength(54);
        expect(paquet.filter((carte) => carte.couleur === null)).toEqual([
            c('J1'),
            c('J2'),
        ]);
    });

    it('lit une pose : cartes pareilles, un joker seul, des 2 qui valent une carte de plus', () => {
        expect(lirePose([])).toBeNull();
        expect(lirePose([c('5P'), c('6P')])).toBeNull();
        expect(lirePose([c('J1'), c('J2')])).toBeNull();
        expect(lirePose([c('J1')])).toEqual({ force: 16, taille: 1 });
        expect(lirePose([c('5P'), c('5C')])).toEqual({ force: 5, taille: 2 });
        expect(lirePose([c('5P'), c('5C')], 3)).toEqual({
            force: 5,
            taille: 2,
        });
        expect(lirePose([c('2P')])).toEqual({ force: 15, taille: 1 });
        expect(lirePose([c('2P')], 1)).toEqual({ force: 15, taille: 1 });
        expect(lirePose([c('2P')], 2)).toEqual({ force: 15, taille: 2 });
        expect(lirePose([c('2P'), c('2C')], 2)).toEqual({
            force: 15,
            taille: 2,
        });
        expect(lirePose([c('2P'), c('2C')], 3)).toEqual({
            force: 15,
            taille: 3,
        });
        expect(lirePose([c('2P'), c('2C'), c('2K')], 4)).toEqual({
            force: 15,
            taille: 4,
        });
    });
});

describe('première manche', () => {
    it('tire les rôles au sort, échange les cartes et fait ouvrir le trou', () => {
        const etat = jeu.creer(['a', 'b', 'c', 'd'], ALEA_FIXE) as EtatTrou;
        expect([...etat.rangs].sort()).toEqual(['a', 'b', 'c', 'd']);
        const [president, vice, secretaire, trou] = etat.rangs as [
            string,
            string,
            string,
            string,
        ];
        expect(etat.phase).toBe('echange');
        expect(etat.table).toEqual([trou, secretaire, vice, president]);
        expect(etat.tour).toBe(trou);
        expect(etat.dons).toEqual([
            { de: president, vers: trou, nombre: 2 },
            { de: vice, vers: secretaire, nombre: 1 },
        ]);
        expect(jeu.attendus(etat)).toEqual([president, vice]);
        expect(
            Object.values(etat.mains).reduce(
                (total, main) => total + main.length,
                0,
            ),
        ).toBe(54);
        expect(jeu.classement(etat)).toBeNull();
        const main = etat.mains.a as CarteTrou[];
        expect(main.map(force)).toEqual(
            [...main.map(force)].sort((x, y) => x - y),
        );
    });

    it('à trois, laisse le secrétaire hors des échanges', () => {
        const etat = jeu.creer(['a', 'b', 'c'], ALEA_FIXE) as EtatTrou;
        const [president, , trou] = etat.rangs as [string, string, string];
        expect(etat.dons).toEqual([{ de: president, vers: trou, nombre: 2 }]);
        expect(etat.mains[president]).toHaveLength(20);
        expect(etat.mains[trou]).toHaveLength(16);
    });

    it('à cinq, laisse le député hors des échanges', () => {
        const etat = jeu.creer(
            ['a', 'b', 'c', 'd', 'e'],
            ALEA_FIXE,
        ) as EtatTrou;
        const depute = etat.rangs[2] as string;
        expect(etat.dons).toHaveLength(2);
        expect(etat.dons.flatMap((don) => [don.de, don.vers])).not.toContain(
            depute,
        );
        expect(jeu.joueursMax).toBe(5);
    });

    it('se joue sans échange quand on est seul', () => {
        const etat = jeu.creer(['a'], ALEA_FIXE) as EtatTrou;
        expect(etat.rangs).toEqual(['a']);
        expect(etat.dons).toEqual([]);
        expect(etat.phase).toBe('jeu');
        expect(etat.tour).toBe('a');
    });
});

describe('jouer un tour de table', () => {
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

    it('exige le même nombre de cartes, strictement plus fortes', () => {
        const ouvert = suite(etatDe(), 'a', jouer('5P'));
        expect(ouvert.pli).toEqual({
            cartes: [c('5P')],
            force: 5,
            taille: 1,
            par: 'a',
        });
        expect(ouvert.tour).toBe('b');
        expect(ouvert.aJouer).toEqual(['c']);
        expect(ouvert.dernier).toEqual({ joueur: 'a', action: 'joue' });
        expect(refus(ouvert, 'b', jouer('4P'))).toBe('coup_invalide');
        expect(refus(ouvert, 'b', jouer('6P', '6C'))).toBe('coup_invalide');
        const battu = suite(ouvert, 'b', jouer('6P'));
        expect(battu.tour).toBe('c');
        expect(battu.aJouer).toEqual([]);

        const paire = suite(etatDe(), 'a', jouer('5P', '5C'));
        expect(refus(paire, 'b', jouer('9P'))).toBe('coup_invalide');
        expect(suite(paire, 'b', jouer('6P', '6C')).pli).toMatchObject({
            force: 6,
            taille: 2,
        });
        const egal = etatDe({
            mains: {
                a: [c('5P'), c('3P')],
                b: [c('5C'), c('9P')],
                c: [c('7P'), c('8P')],
            },
        });
        expect(refus(suite(egal, 'a', jouer('5P')), 'b', jouer('5C'))).toBe(
            'coup_invalide',
        );
    });

    it('ne fait qu’un tour de table : le dernier à avoir posé ouvre le suivant', () => {
        let etat = suite(etatDe(), 'a', jouer('5P'));
        etat = suite(etat, 'b', jouer('9P'));
        expect(etat.tour).toBe('c');
        etat = suite(etat, 'c', PASSER);
        expect(etat.dernier).toEqual({ joueur: 'c', action: 'passe' });
        expect(etat.pli).toBeNull();
        expect(etat.passes).toEqual([]);
        expect(etat.tour).toBe('b');
        expect(refus(etat, 'b', PASSER)).toBe('coup_invalide');
        etat = suite(etat, 'b', jouer('4P'));
        expect(etat.aJouer).toEqual(['a']);
        expect(etat.tour).toBe('c');
    });

    it('laisse passer : la main va au joueur suivant', () => {
        let etat = suite(etatDe(), 'a', jouer('3P'));
        etat = suite(etat, 'b', PASSER);
        expect(etat.passes).toEqual(['b']);
        expect(etat.tour).toBe('c');
        etat = suite(etat, 'c', jouer('7P'));
        expect(etat.pli).toBeNull();
        expect(etat.tour).toBe('c');
    });
});

describe('les 2 et les jokers', () => {
    it('joue un 2 seul comme une carte plus forte que l’as', () => {
        let etat = suite(etatDe({ tour: 'c' }), 'c', jouer('1P'));
        expect(etat.aJouer).toEqual(['b']);
        etat = suite(etat, 'a', jouer('2P'));
        expect(etat.pli).toMatchObject({ force: 15, taille: 1, par: 'a' });
        expect(refus(etat, 'b', jouer('9P'))).toBe('coup_invalide');
        expect(suite(etatDe(), 'a', jouer('2P')).pli).toMatchObject({
            taille: 1,
        });
    });

    it('fait valoir un 2 pour une paire, deux pour un trio, trois pour un quatuor', () => {
        const mains = {
            a: [c('2P'), c('2C'), c('2K'), c('3P')],
            b: [c('4P'), c('4C'), c('4K'), c('4T'), c('9P'), c('9C')],
            c: [c('7P'), c('7C'), c('7K'), c('8P')],
        };
        const depart = etatDe({ mains, tour: 'b' });
        const paire = suite(suite(depart, 'b', jouer('9P', '9C')), 'c', PASSER);
        expect(refus(paire, 'a', jouer('3P'))).toBe('coup_invalide');
        const depute = etatDe({
            mains,
            tour: 'a',
            pli: { cartes: [c('9P'), c('9C')], force: 9, taille: 2, par: 'b' },
            aJouer: ['c'],
        });
        expect(suite(depute, 'a', jouer('2P')).pli).toMatchObject({
            force: 15,
            taille: 2,
        });
        expect(suite(depute, 'a', jouer('2P', '2C')).pli).toMatchObject({
            force: 15,
            taille: 2,
        });
        expect(refus(depute, 'a', jouer('2P', '2C', '2K'))).toBe(
            'coup_invalide',
        );
        const trio = {
            ...depute,
            pli: {
                cartes: [c('7P'), c('7C'), c('7K')],
                force: 7,
                taille: 3,
                par: 'c',
            },
        };
        expect(refus(trio, 'a', jouer('2P'))).toBe('coup_invalide');
        expect(suite(trio, 'a', jouer('2P', '2C')).pli?.taille).toBe(3);
        const quatuor = {
            ...depute,
            pli: {
                cartes: [c('4P'), c('4C'), c('4K'), c('4T')],
                force: 4,
                taille: 4,
                par: 'b',
            },
        };
        expect(suite(quatuor, 'a', jouer('2P', '2C', '2K')).pli?.taille).toBe(
            4,
        );
        const surUnDeux = {
            ...depute,
            pli: { cartes: [c('2T')], force: 15, taille: 2, par: 'b' },
        };
        expect(refus(surUnDeux, 'a', jouer('2P'))).toBe('coup_invalide');
    });

    it('fait tout battre par le joker, qui clôt le tour de table', () => {
        const mains = {
            a: [c('J1'), c('J2'), c('3P')],
            b: [c('2P'), c('2C'), c('2K'), c('9P')],
            c: [c('7P'), c('8P')],
        };
        const trois = suite(
            etatDe({ mains, tour: 'b' }),
            'b',
            jouer('2P', '2C', '2K'),
        );
        expect(trois.pli).toMatchObject({ taille: 3, force: 15 });
        expect(refus(suite(trois, 'c', PASSER), 'a', jouer('J1', 'J2'))).toBe(
            'coup_invalide',
        );
        const battu = suite(trois, 'c', PASSER);
        expect(battu.tour).toBe('a');
        expect(suite(battu, 'a', jouer('J1')).tour).toBe('a');
        const ouvert = suite(etatDe({ mains }), 'a', jouer('J1'));
        expect(ouvert.pli).toBeNull();
        expect(ouvert.aJouer).toEqual([]);
        expect(ouvert.tour).toBe('a');
        expect(ouvert.dernier).toEqual({ joueur: 'a', action: 'joue' });
    });
});

describe('sortir', () => {
    it('passe la main au suivant quand le dernier à avoir posé est sorti', () => {
        const depart = etatDe({
            ordre: ['a', 'b', 'c', 'd'],
            mains: {
                a: [c('9P')],
                b: [c('4P'), c('6P')],
                c: [c('7P'), c('8P')],
                d: [c('3C'), c('3K')],
            },
        });
        let etat = suite(depart, 'a', jouer('9P'));
        expect(etat.sortis).toEqual(['a']);
        etat = suite(etat, 'b', PASSER);
        etat = suite(etat, 'c', PASSER);
        etat = suite(etat, 'd', PASSER);
        expect(etat.pli).toBeNull();
        expect(etat.tour).toBe('b');
        etat = suite(etat, 'b', jouer('4P'));
        expect(etat.aJouer).toEqual(['d']);
    });

    it('passe la main au suivant quand on sort sur un joker', () => {
        const depart = etatDe({
            mains: {
                a: [c('J1')],
                b: [c('4P'), c('6P')],
                c: [c('7P'), c('8P')],
            },
        });
        const etat = suite(depart, 'a', jouer('J1'));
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
        let etat = etatDe({ ordre: joueurs, mains });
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
        expect(etat.table).toEqual(['d', 'c', 'b', 'a']);
        expect(etat.points).toEqual({ a: 3, b: 2, c: 1, d: 0 });
        expect(etat.phase).toBe('echange');
        expect(etat.sortis).toEqual([]);
        expect(etat.dernier).toEqual({ joueur: 'c', action: 'joue' });
    });

    it('fait donner au trou ses 2 meilleures cartes et au secrétaire sa meilleure', () => {
        const etat = mancheFinie(['a', 'b', 'c', 'd']);
        expect(Object.values(etat.mains).map((main) => main.length)).toEqual([
            16, 15, 12, 11,
        ]);
        expect(etat.dons).toEqual([
            { de: 'a', vers: 'd', nombre: 2 },
            { de: 'b', vers: 'c', nombre: 1 },
        ]);
        expect(jeu.attendus(etat)).toEqual(['a', 'b']);
        const plusForteDuTrou = Math.max(
            ...(etat.mains.d as CarteTrou[]).map(force),
        );
        const recues = (etat.mains.a as CarteTrou[])
            .map(force)
            .sort((x, y) => y - x);
        expect(recues[1]).toBeGreaterThanOrEqual(plusForteDuTrou);
    });

    it('laisse le président et le vice rendre les cartes de leur choix, puis le trou ouvre', () => {
        let etat = mancheFinie(['a', 'b', 'c', 'd']);
        const [premiere, seconde] = etat.mains.a as [CarteTrou, CarteTrou];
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
        expect(etat.mains.a).toHaveLength(14);
        expect(etat.mains.d).toHaveLength(13);
        expect(etat.mains.d).toContainEqual(premiere);
        expect(etat.dernier).toEqual({ joueur: 'a', action: 'donne' });
        expect(jeu.attendus(etat)).toEqual(['b']);

        etat = suite(etat, 'b', donner((etat.mains.b as [CarteTrou])[0].id));
        expect(etat.phase).toBe('jeu');
        expect(etat.tour).toBe('d');
        expect(jeu.attendus(etat)).toEqual(['d']);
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
            table: ['a', 'b', 'c'],
            pli: { cartes: [c('5P'), c('5C')], force: 5, taille: 2, par: 'a' },
            passes: [],
            aJouer: ['c'],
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
