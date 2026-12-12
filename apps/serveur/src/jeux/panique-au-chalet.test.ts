import { describe, expect, it } from 'vitest';
import type { Alea } from './jeu.ts';
import {
    ARMES,
    DEPARTS,
    type EtatChalet,
    LARGEUR_PLAN,
    PASSAGES,
    PIECES,
    PLAN,
    PORTES,
    SUSPECTS,
    destinations,
    distances,
    paniqueAuChalet as jeu,
} from './panique-au-chalet.ts';

const ALEA_FIXE: Alea = { entier: () => 0 };
const c = (colonne: number, rangee: number) => rangee * LARGEUR_PLAN + colonne;

function etatDe(surcharge: Partial<EtatChalet> = {}): EtatChalet {
    return {
        ordre: ['a', 'b', 'c'],
        mains: {
            a: ['s5', 'a5', 'B'],
            b: ['s0', 'a1', 'C'],
            c: ['s1', 'a0', 'A'],
        },
        solution: { suspect: 's3', arme: 'a3', piece: 'E' },
        positions: { a: 'D', b: 7, c: 15 },
        tour: 'a',
        phase: 'hypothese',
        de: 0,
        des: [0, 0],
        hypothese: null,
        refutateur: null,
        elimines: [],
        journal: [],
        vues: { a: [], b: [], c: [] },
        gagnant: null,
        ...surcharge,
    };
}

function suite(etat: EtatChalet, joueur: string, coup: unknown): EtatChalet {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    if ('erreur' in tour) {
        throw new Error(`Refus inattendu : ${tour.erreur}`);
    }
    return tour.etat as EtatChalet;
}

function refus(etat: EtatChalet, joueur: string, coup: unknown): string | null {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    return 'erreur' in tour ? tour.erreur : null;
}

const supposer = (suspect: unknown, arme: unknown) => ({
    type: 'supposer',
    suspect,
    arme,
});
const accuser = (suspect: unknown, arme: unknown, piece: unknown) => ({
    type: 'accuser',
    suspect,
    arme,
    piece,
});

describe('plan du chalet', () => {
    it('relie chaque pièce au couloir par ses portes', () => {
        expect(PLAN).toHaveLength(LARGEUR_PLAN * 19);
        for (const piece of PIECES) {
            const portes = PORTES[piece] as number[];
            expect(portes.length).toBeGreaterThan(0);
            for (const porte of portes) {
                expect(PLAN[porte]).toBe(piece.toLowerCase());
                expect(
                    [
                        porte - 1,
                        porte + 1,
                        porte - LARGEUR_PLAN,
                        porte + LARGEUR_PLAN,
                    ].some((voisine) => PLAN[voisine] === piece),
                ).toBe(true);
            }
        }
        expect(DEPARTS.every((depart) => PLAN[depart] === '.')).toBe(true);
        expect(PASSAGES[PASSAGES.A as string]).toBe('A');
        expect(PASSAGES[PASSAGES.C as string]).toBe('C');
    });

    it('mesure les trajets dans les couloirs', () => {
        const duCouloir = distances(c(4, 6));
        expect(duCouloir.get(c(4, 6))).toBe(0);
        expect(duCouloir.get(c(4, 5))).toBe(1);
        expect(duCouloir.get(c(0, 0))).toBeUndefined();
        expect(duCouloir.get(c(22, 18))).toBeUndefined();
        expect(duCouloir.get(c(7, 0))).toBe(9);
        expect(duCouloir.get(c(22, 13))).toBe(25);
        const dUnePiece = distances('A');
        expect(dUnePiece.get(c(4, 5))).toBe(1);
        expect(dUnePiece.get(c(6, 2))).toBe(1);
    });

    it('propose d’entrer dans les pièces à portée, ou de s’en approcher', () => {
        const proches = destinations(c(4, 6), 3);
        expect(proches).toHaveLength(9);
        expect(proches.find((choix) => choix.piece === 'A')).toEqual({
            piece: 'A',
            arrivee: 'A',
            reste: 0,
        });
        expect(proches.find((choix) => choix.piece === 'D')).toEqual({
            piece: 'D',
            arrivee: 'D',
            reste: 0,
        });
        expect(proches.find((choix) => choix.piece === 'B')).toEqual({
            piece: 'B',
            arrivee: c(6, 5),
            reste: 4,
        });
        const dUnePiece = destinations('A', 9);
        expect(dUnePiece.map((choix) => choix.piece)).not.toContain('A');
        expect(dUnePiece.find((choix) => choix.piece === 'D')).toMatchObject({
            reste: 0,
        });
        expect(dUnePiece.find((choix) => choix.piece === 'I')?.reste).toBe(15);
    });
});

describe('mise en place', () => {
    it('cache un suspect, une arme et une pièce, et distribue le reste', () => {
        const etat = jeu.creer(['a', 'b', 'c'], ALEA_FIXE) as EtatChalet;
        const distribuees = Object.values(etat.mains).flat();
        expect(distribuees).toHaveLength(18);
        expect(SUSPECTS).toContain(etat.solution.suspect);
        expect(ARMES).toContain(etat.solution.arme);
        expect(PIECES).toContain(etat.solution.piece);
        expect(distribuees).not.toContain(etat.solution.suspect);
        expect(distribuees).not.toContain(etat.solution.arme);
        expect(distribuees).not.toContain(etat.solution.piece);
        expect(etat.positions).toEqual({ a: 7, b: 15, c: 138 });
        expect(etat).toMatchObject({ tour: 'a', phase: 'deplacement' });
        expect(jeu.attendus(etat)).toEqual(['a']);
        expect(jeu.classement(etat)).toBeNull();
        expect(jeu.vuePublique(etat)).toMatchObject({
            solution: null,
            tailles: { a: 6, b: 6, c: 6 },
            passage: null,
            destinations: [],
        });
    });
});

describe('déplacement', () => {
    const depart = () =>
        etatDe({
            phase: 'deplacement',
            positions: { a: c(5, 6), b: 7, c: 15 },
        });

    it('lance le dé puis choisit sa destination', () => {
        const etat = depart();
        expect(refus(etat, 'b', { type: 'lancer' })).toBe('pas_ton_tour');
        expect(refus(etat, 'a', { type: 'voler' })).toBe('coup_invalide');
        expect(refus(etat, 'a', { type: 'passage' })).toBe('coup_invalide');
        const lance = suite(etat, 'a', { type: 'lancer' });
        expect(lance).toMatchObject({ phase: 'trajet', de: 2, des: [1, 1] });
        const vue = jeu.vuePublique(lance) as { destinations: unknown[] };
        expect(vue.destinations).toHaveLength(9);
        expect(refus(lance, 'a', { type: 'aller', piece: 'Z' })).toBe(
            'coup_invalide',
        );
        expect(refus(lance, 'a', { type: 'courir', piece: 'A' })).toBe(
            'coup_invalide',
        );
        expect(refus(lance, 'a', accuser('s3', 'a3', 'E'))).toBe(
            'coup_invalide',
        );
        const approche = suite(lance, 'a', { type: 'aller', piece: 'A' });
        expect(approche).toMatchObject({ phase: 'fin' });
        expect(approche.positions.a).toBe(c(4, 5));
        const entre = suite(suite(approche, 'a', { type: 'finir' }), 'b', {
            type: 'lancer',
        });
        expect(entre.tour).toBe('b');
        const devantLaPorte = suite(
            etatDe({
                phase: 'trajet',
                de: 1,
                positions: { a: c(4, 5), b: 7, c: 15 },
            }),
            'a',
            { type: 'aller', piece: 'A' },
        );
        expect(devantLaPorte).toMatchObject({ phase: 'hypothese' });
        expect(devantLaPorte.positions.a).toBe('A');
    });

    it('emprunte un passage secret entre deux pièces d’angle', () => {
        const etat = etatDe({
            phase: 'deplacement',
            positions: { a: 'A', b: 7, c: 15 },
        });
        expect(jeu.vuePublique(etat)).toMatchObject({ passage: 'I' });
        const passe = suite(etat, 'a', { type: 'passage' });
        expect(passe.positions.a).toBe('I');
        expect(passe.phase).toBe('hypothese');
    });
});

describe('hypothèse', () => {
    it('refuse les cartes inconnues', () => {
        const etat = etatDe();
        expect(
            refus(etat, 'a', { ...supposer('s0', 'a0'), type: 'dire' }),
        ).toBe('coup_invalide');
        expect(refus(etat, 'a', supposer('s9', 'a0'))).toBe('coup_invalide');
        expect(refus(etat, 'a', supposer('s0', 'A'))).toBe('coup_invalide');
    });

    it('fait montrer une carte par le premier joueur qui en a une', () => {
        const etat = suite(etatDe(), 'a', supposer('s0', 'a2'));
        expect(etat.phase).toBe('fin');
        expect(etat.hypothese).toEqual({
            suspect: 's0',
            arme: 'a2',
            piece: 'D',
        });
        expect(etat.vues.a).toEqual([{ carte: 's0', par: 'b' }]);
        expect(etat.journal).toEqual([
            { joueur: 'a', suspect: 's0', arme: 'a2', piece: 'D', par: 'b' },
        ]);
        expect(jeu.vuePrivee(etat, 'a')).toEqual({
            main: ['s5', 'a5', 'B'],
            vues: [{ carte: 's0', par: 'b' }],
            aMontrer: [],
        });
        expect(jeu.vuePrivee(etat, 'tele')).toEqual({
            main: [],
            vues: [],
            aMontrer: [],
        });
        const plusLoin = suite(etatDe(), 'a', supposer('s1', 'a5'));
        expect(plusLoin.vues.a).toEqual([{ carte: 's1', par: 'c' }]);
    });

    it('laisse choisir la carte quand plusieurs conviennent', () => {
        const etat = suite(etatDe(), 'a', supposer('s0', 'a1'));
        expect(etat).toMatchObject({ phase: 'refutation', refutateur: 'b' });
        expect(jeu.attendus(etat)).toEqual(['b']);
        expect(jeu.vuePrivee(etat, 'b')).toMatchObject({
            aMontrer: ['s0', 'a1'],
        });
        expect(jeu.vuePrivee(etat, 'c')).toMatchObject({ aMontrer: [] });
        expect(refus(etat, 'a', { type: 'montrer', carte: 's0' })).toBe(
            'pas_ton_tour',
        );
        expect(refus(etat, 'b', { type: 'montrer', carte: 'C' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'b', { type: 'cacher', carte: 's0' })).toBe(
            'coup_invalide',
        );
        const montre = suite(etat, 'b', { type: 'montrer', carte: 'a1' });
        expect(montre).toMatchObject({ phase: 'fin', refutateur: null });
        expect(montre.vues.a).toEqual([{ carte: 'a1', par: 'b' }]);
    });

    it('note quand personne ne peut réfuter', () => {
        const etat = suite(etatDe(), 'a', supposer('s2', 'a2'));
        expect(etat.phase).toBe('fin');
        expect(etat.journal[0]?.par).toBeNull();
        expect(etat.vues.a).toEqual([]);
    });
});

describe('fin de tour et accusation', () => {
    const fin = () => etatDe({ phase: 'fin' });

    it('passe la main au joueur suivant', () => {
        expect(refus(fin(), 'a', { type: 'attendre' })).toBe('coup_invalide');
        expect(suite(fin(), 'a', { type: 'finir' })).toMatchObject({
            tour: 'b',
            phase: 'deplacement',
            hypothese: null,
        });
        expect(
            suite(etatDe({ phase: 'fin', elimines: ['b'] }), 'a', {
                type: 'finir',
            }).tour,
        ).toBe('c');
    });

    it('donne la victoire à l’accusation juste', () => {
        expect(refus(fin(), 'a', accuser('s9', 'a3', 'E'))).toBe(
            'coup_invalide',
        );
        expect(refus(fin(), 'a', accuser('s3', 'x', 'E'))).toBe(
            'coup_invalide',
        );
        expect(refus(fin(), 'a', accuser('s3', 'a3', 'Z'))).toBe(
            'coup_invalide',
        );
        const etat = suite(fin(), 'a', accuser('s3', 'a3', 'E'));
        expect(etat).toMatchObject({ phase: 'fini', gagnant: 'a' });
        expect(jeu.classement(etat)).toEqual(['a', 'b', 'c']);
        expect(jeu.attendus(etat)).toEqual([]);
        expect(jeu.vuePublique(etat)).toMatchObject({
            solution: { suspect: 's3', arme: 'a3', piece: 'E' },
            gagnant: 'a',
        });
        expect(refus(etat, 'b', { type: 'lancer' })).toBe('partie_terminee');
    });

    it('élimine l’auteur d’une accusation fausse', () => {
        const faux = accuser('s3', 'a3', 'A');
        const etat = suite(etatDe({ phase: 'deplacement' }), 'a', faux);
        expect(etat).toMatchObject({
            phase: 'deplacement',
            tour: 'b',
            elimines: ['a'],
        });
        const fini = suite(
            suite(etat, 'b', accuser('s2', 'a3', 'E')),
            'c',
            accuser('s3', 'a2', 'E'),
        );
        expect(fini).toMatchObject({ phase: 'fini', gagnant: null });
        expect(fini.elimines).toEqual(['a', 'b', 'c']);
        const gagne = suite(etat, 'b', accuser('s3', 'a3', 'E'));
        expect(jeu.classement(gagne)).toEqual(['b', 'c', 'a']);
    });
});

describe('coup automatique', () => {
    it('joue un coup permis à chaque phase', () => {
        const auto = (surcharge: Partial<EtatChalet>, joueur = 'a') =>
            jeu.coupAutomatique?.(etatDe(surcharge), joueur);
        expect(auto({ phase: 'deplacement' })).toEqual({ type: 'lancer' });
        expect(auto({ phase: 'trajet', de: 2 })).toEqual({
            type: 'aller',
            piece: 'A',
        });
        expect(auto({ phase: 'hypothese' })).toEqual({
            type: 'supposer',
            suspect: 's0',
            arme: 'a0',
        });
        expect(auto({ phase: 'fin' })).toEqual({ type: 'finir' });
        expect(
            auto(
                {
                    phase: 'refutation',
                    refutateur: 'b',
                    hypothese: { suspect: 's0', arme: 'a1', piece: 'D' },
                },
                'b',
            ),
        ).toEqual({ type: 'montrer', carte: 's0' });
    });
});
