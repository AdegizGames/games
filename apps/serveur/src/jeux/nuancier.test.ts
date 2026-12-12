import { describe, expect, it } from 'vitest';
import { ARBITRE, type Alea, lireReglages } from './jeu.ts';
import {
    DELAI_INDICE_NUANCIER_MS,
    DELAI_POSE_MS,
    DELAI_REVELATION_NUANCIER_MS,
    type EtatNuancier,
    NUANCES,
    ecart,
    nuancier as jeu,
    pointsDuPion,
} from './nuancier.ts';

const ALEA_FIXE: Alea = { entier: () => 0 };
const TEMPS = { type: 'temps' };

function etatDe(surcharge: Partial<EtatNuancier> = {}): EtatNuancier {
    return {
        regles: lireReglages(jeu.options, null),
        ordre: ['a', 'b', 'c'],
        phase: 'pose',
        tour: 1,
        tours: 6,
        etape: 1,
        rang: 0,
        donneur: 'a',
        options: [100, 5, 200, 300],
        cible: 100,
        indices: ['mer'],
        pions: { a: [], b: [], c: [] },
        points: { a: 0, b: 0, c: 0 },
        gains: {},
        ...surcharge,
    };
}

function suite(
    etat: EtatNuancier,
    joueur: string,
    coup: unknown,
): EtatNuancier {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    if ('erreur' in tour) {
        throw new Error(`Refus inattendu : ${tour.erreur}`);
    }
    return tour.etat as EtatNuancier;
}

function refus(
    etat: EtatNuancier,
    joueur: string,
    coup: unknown,
): string | null {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    return 'erreur' in tour ? tour.erreur : null;
}

const poser = (position: unknown) => ({ type: 'poser', case: position });
const indice = (mot: unknown, option: unknown = 0) => ({
    type: 'indice',
    mot,
    option,
});

describe('barème', () => {
    it('mesure l’écart en cases, diagonales comprises', () => {
        expect(
            [100, 131, 162, 103, 99, 70].map((nuance) => ecart(nuance, 100)),
        ).toEqual([0, 1, 2, 3, 1, 1]);
        expect([0, 1, 2, 3, 9].map(pointsDuPion)).toEqual([3, 2, 1, 0, 0]);
    });
});

describe('premier indice', () => {
    it('propose quatre nuances au donneur', () => {
        const etat = jeu.creer(['a', 'b', 'c'], ALEA_FIXE) as EtatNuancier;
        expect(etat).toMatchObject({
            phase: 'indice',
            tour: 1,
            tours: 6,
            etape: 1,
            donneur: 'a',
        });
        expect(new Set(etat.options).size).toBe(4);
        expect(
            etat.options.every((nuance) => nuance >= 0 && nuance < NUANCES),
        ).toBe(true);
        expect(
            (
                jeu.creer(
                    ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
                    ALEA_FIXE,
                ) as EtatNuancier
            ).tours,
        ).toBe(7);
        expect(jeu.attendus(etat)).toEqual(['a']);
        expect(jeu.classement(etat)).toBeNull();
        expect(jeu.echeance?.(etat)).toEqual({
            cle: 'indice-1-1-0',
            delaiMs: DELAI_INDICE_NUANCIER_MS,
            joueur: ARBITRE,
            coup: TEMPS,
        });
        expect(jeu.vuePrivee(etat, 'a')).toEqual({
            options: etat.options,
            cible: null,
        });
        expect(jeu.vuePrivee(etat, 'b')).toEqual({ options: [], cible: null });
        expect(jeu.vuePublique(etat)).toMatchObject({
            cible: null,
            poseur: null,
            indices: [],
        });
    });

    it('tient en un seul mot et fixe la nuance à trouver', () => {
        const depart = etatDe({ phase: 'indice', indices: [], cible: 0 });
        expect(refus(depart, 'b', indice('mer'))).toBe('pas_ton_tour');
        expect(refus(depart, 'a', { ...indice('mer'), type: 'crier' })).toBe(
            'indice_refuse',
        );
        expect(refus(depart, 'a', { type: 'passer' })).toBe('indice_refuse');
        expect(refus(depart, 'a', indice(7))).toBe('indice_refuse');
        expect(refus(depart, 'a', indice('   '))).toBe('indice_refuse');
        expect(refus(depart, 'a', indice('deux mots'))).toBe('indice_refuse');
        expect(refus(depart, 'a', indice('a'.repeat(31)))).toBe(
            'indice_refuse',
        );
        expect(refus(depart, 'a', indice('mer', 9))).toBe('coup_invalide');
        expect(refus(depart, 'a', indice('mer', 'x'))).toBe('coup_invalide');
        const etat = suite(depart, 'a', indice(' Océan ', 2));
        expect(etat).toMatchObject({
            phase: 'pose',
            cible: 200,
            indices: ['Océan'],
        });
        expect(jeu.attendus(etat)).toEqual(['b']);
        expect(jeu.vuePublique(etat)).toMatchObject({ poseur: 'b' });
        expect(jeu.vuePrivee(etat, 'a')).toMatchObject({ cible: 200 });
        expect(jeu.echeance?.(etat)).toEqual({
            cle: 'pose-1-1-0',
            delaiMs: DELAI_POSE_MS,
            joueur: ARBITRE,
            coup: TEMPS,
        });
    });

    it('saute le tour du donneur qui tarde', () => {
        const etat = suite(
            etatDe({ phase: 'indice', indices: [] }),
            ARBITRE,
            TEMPS,
        );
        expect(etat).toMatchObject({ phase: 'indice', tour: 2, donneur: 'b' });
        expect(refus(etatDe(), ARBITRE, { type: 'suite' })).toBe(
            'coup_invalide',
        );
    });
});

describe('pose des pions', () => {
    it('donne une case libre à chaque joueur, chacun son tour', () => {
        const etat = etatDe();
        expect(refus(etat, 'a', poser(131))).toBe('pas_ton_tour');
        expect(refus(etat, 'c', poser(131))).toBe('pas_ton_tour');
        expect(refus(etat, 'b', { type: 'lancer', case: 131 })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'b', poser('x'))).toBe('coup_invalide');
        expect(refus(etat, 'b', poser(-1))).toBe('coup_invalide');
        expect(refus(etat, 'b', poser(NUANCES))).toBe('coup_invalide');
        expect(refus(etat, 'b', poser(1.5))).toBe('coup_invalide');
        const un = suite(etat, 'b', poser(131));
        expect(un.pions.b).toEqual([131]);
        expect(un).toMatchObject({ phase: 'pose', rang: 1 });
        expect(jeu.attendus(un)).toEqual(['c']);
        expect(jeu.vuePublique(un)).toMatchObject({ poseur: 'c' });
        expect(jeu.echeance?.(un)).toMatchObject({ cle: 'pose-1-1-1' });
        expect(refus(un, 'c', poser(131))).toBe('case_prise');
        expect(refus(un, 'b', poser(132))).toBe('pas_ton_tour');
        const deux = suite(un, 'c', poser(162));
        expect(deux).toMatchObject({ phase: 'indice', etape: 2, rang: 0 });
        expect(jeu.attendus(deux)).toEqual(['a']);
    });

    it('part du voisin du donneur, puis repart en sens inverse', () => {
        const ordre = ['a', 'b', 'c', 'd'];
        const pions = { a: [], b: [], c: [], d: [] };
        const file = (depart: EtatNuancier) => {
            const poseurs: string[] = [];
            let etat = depart;
            while (etat.phase === 'pose') {
                const [qui] = jeu.attendus(etat) as [string];
                poseurs.push(qui);
                etat = suite(etat, qui, poser(poseurs.length));
            }
            return poseurs;
        };
        expect(file(etatDe({ ordre, pions, donneur: 'b' }))).toEqual([
            'c',
            'd',
            'a',
        ]);
        expect(file(etatDe({ ordre, pions, donneur: 'b', etape: 2 }))).toEqual([
            'a',
            'd',
            'c',
        ]);
        expect(file(etatDe({ ordre, pions, donneur: 'd', etape: 2 }))).toEqual([
            'c',
            'b',
            'a',
        ]);
    });

    it('saute le joueur qui tarde ou qui passe, sans lui donner de pion', () => {
        const un = suite(etatDe(), ARBITRE, TEMPS);
        expect(un).toMatchObject({ phase: 'pose', etape: 1, rang: 1 });
        expect(un.pions).toEqual({ a: [], b: [], c: [] });
        expect(jeu.attendus(un)).toEqual(['c']);
        expect(suite(un, ARBITRE, TEMPS)).toMatchObject({
            phase: 'indice',
            etape: 2,
            rang: 0,
        });
        const passe = suite(etatDe(), 'b', { type: 'passer' });
        expect(passe.pions.b).toEqual([]);
        expect(jeu.attendus(passe)).toEqual(['c']);
        const second = etatDe({ etape: 2, pions: { a: [], b: [], c: [162] } });
        expect(jeu.attendus(second)).toEqual(['c']);
        const dernier = suite(second, ARBITRE, TEMPS);
        expect(jeu.attendus(dernier)).toEqual(['b']);
        expect(suite(dernier, 'b', poser(100)).pions.b).toEqual([100]);
        expect(suite(dernier, ARBITRE, TEMPS).phase).toBe('revelation');
    });
});

describe('second indice et révélation', () => {
    const avantSecond = () =>
        etatDe({
            phase: 'indice',
            etape: 2,
            pions: { a: [], b: [131], c: [162] },
        });

    it('accepte deux mots, ou aucun', () => {
        const depart = avantSecond();
        expect(refus(depart, 'a', indice('un deux trois'))).toBe(
            'indice_refuse',
        );
        const etat = suite(depart, 'a', indice('vert bouteille'));
        expect(etat).toMatchObject({
            phase: 'pose',
            etape: 2,
            indices: ['mer', 'vert bouteille'],
            cible: 100,
        });
        expect(suite(depart, 'a', { type: 'passer' }).phase).toBe('revelation');
        expect(suite(depart, ARBITRE, TEMPS).phase).toBe('revelation');
    });

    it('compte les pions proches de la nuance, et récompense le donneur', () => {
        const pose = suite(
            suite(
                etatDe({
                    etape: 2,
                    indices: ['mer', 'vert bouteille'],
                    pions: { a: [], b: [131], c: [162] },
                    points: { a: 1, b: 0, c: 4 },
                }),
                'c',
                poser(103),
            ),
            'b',
            poser(100),
        );
        expect(pose.phase).toBe('revelation');
        expect(pose.gains).toEqual({ a: 2, b: 5, c: 1 });
        expect(pose.points).toEqual({ a: 3, b: 5, c: 5 });
        expect(jeu.vuePublique(pose)).toMatchObject({
            cible: 100,
            pions: { b: [131, 100], c: [162, 103] },
        });
        expect(jeu.attendus(pose)).toEqual(['a', 'b', 'c']);
        expect(jeu.echeance?.(pose)).toEqual({
            cle: 'revelation-1-2-0',
            delaiMs: DELAI_REVELATION_NUANCIER_MS,
            joueur: ARBITRE,
            coup: TEMPS,
        });
    });
});

describe('suite et fin', () => {
    it('passe au donneur suivant', () => {
        const etat = etatDe({ phase: 'revelation', etape: 2 });
        expect(refus(etat, 'intrus', { type: 'suite' })).toBe('pas_ton_tour');
        expect(refus(etat, 'a', poser(4))).toBe('coup_invalide');
        const suivant = suite(etat, 'c', { type: 'suite' });
        expect(suivant).toMatchObject({
            phase: 'indice',
            tour: 2,
            etape: 1,
            donneur: 'b',
            indices: [],
            pions: { a: [], b: [], c: [] },
        });
        expect(suite(etat, ARBITRE, TEMPS).tour).toBe(2);
    });

    it('classe les joueurs aux points après le dernier tour', () => {
        const etat = suite(
            etatDe({
                phase: 'revelation',
                tour: 6,
                points: { a: 3, b: 9, c: 5 },
            }),
            'a',
            { type: 'suite' },
        );
        expect(etat.phase).toBe('fini');
        expect(jeu.classement(etat)).toEqual(['b', 'c', 'a']);
        expect(jeu.attendus(etat)).toEqual([]);
        expect(jeu.echeance?.(etat)).toBeNull();
        expect(refus(etat, 'a', { type: 'suite' })).toBe('partie_terminee');
        expect(jeu.vuePublique(etat)).toMatchObject({ cible: 100 });
    });
});

describe('coup automatique', () => {
    it('ne joue que ce qui ne demande aucun choix', () => {
        const auto = (surcharge: Partial<EtatNuancier>) =>
            jeu.coupAutomatique?.(etatDe(surcharge), 'a');
        expect(auto({ phase: 'revelation' })).toEqual({ type: 'suite' });
        expect(auto({ phase: 'indice', etape: 2 })).toEqual({ type: 'passer' });
        expect(auto({ phase: 'indice', etape: 1 })).toBeNull();
        expect(auto({ phase: 'pose' })).toEqual({ type: 'passer' });
        expect(auto({ phase: 'fini' })).toBeNull();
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
        const reglages = { pose: 30000, choix: 2 };
        const etat = jeu.creer(
            ['a', 'b', 'c', 'd', 'e'].slice(0, jeu.joueursMin),
            { entier: () => 0 },
            reglages,
        ) as { regles: unknown };
        expect(etat.regles).toEqual(reglages);
    });
});
