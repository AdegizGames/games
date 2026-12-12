import { describe, expect, it } from 'vitest';
import type { Couleur } from './cartes.ts';
import { type Alea, lireReglages } from './jeu.ts';
import {
    type CarteRami,
    type Combinaison,
    type EtatRami,
    MAIN_RAMI,
    MANCHES_RAMI,
    OUVERTURE,
    arranger,
    creerPaquetRami,
    estFou,
    penalite,
    pointsDeCombinaison,
    ramiDesFous as jeu,
} from './rami-des-fous.ts';

const ALEA_FIXE: Alea = { entier: () => 0 };

let compteur = 0;

function c(code: string): CarteRami {
    compteur += 1;
    return {
        id: `${code}-${String(compteur)}`,
        valeur: Number(code.slice(0, -1)),
        couleur: code.slice(-1) as Couleur,
    };
}

function fou(): CarteRami {
    compteur += 1;
    return { id: `F-${String(compteur)}`, valeur: 0, couleur: null };
}

function valeurs(combinaison: Combinaison | null): number[] | null {
    return combinaison?.poses.map((pose) => pose.valeur) ?? null;
}

function combinaisonDe(...codes: string[]): Combinaison {
    return arranger(codes.map(c)) as Combinaison;
}

function etatDe(surcharge: Partial<EtatRami> = {}): EtatRami {
    return {
        regles: lireReglages(jeu.options, null),
        ordre: ['a', 'b', 'c'],
        mains: { a: [], b: [c('2P')], c: [c('3P')] },
        pioche: [c('9K'), c('8K')],
        defausse: [c('4T')],
        table: [],
        ouverts: [],
        tour: 'a',
        phase: 'jeu',
        manche: 1,
        scores: { a: 0, b: 0, c: 0 },
        dernier: null,
        ...surcharge,
    };
}

function suite(etat: EtatRami, joueur: string, coup: unknown): EtatRami {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    if ('erreur' in tour) {
        throw new Error(`Refus inattendu : ${tour.erreur}`);
    }
    return tour.etat as EtatRami;
}

function refus(etat: EtatRami, joueur: string, coup: unknown): string | null {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    return 'erreur' in tour ? tour.erreur : null;
}

const ids = (cartes: CarteRami[]) => cartes.map((carte) => carte.id);

describe('paquet', () => {
    it('compte deux jeux de 52 cartes et 4 fous', () => {
        const paquet = creerPaquetRami();
        expect(paquet).toHaveLength(108);
        expect(new Set(paquet.map((carte) => carte.id)).size).toBe(108);
        expect(paquet.filter(estFou)).toHaveLength(4);
    });
});

describe('combinaisons', () => {
    it('reconnaît un groupe de trois ou quatre cartes de couleurs différentes', () => {
        expect(arranger([c('7P'), c('7C'), c('7K')])?.genre).toBe('groupe');
        expect(valeurs(arranger([c('7P'), c('7C'), fou(), c('7K')]))).toEqual([
            7, 7, 7, 7,
        ]);
        expect(valeurs(arranger([c('1P'), c('1C'), c('1K')]))).toEqual([
            14, 14, 14,
        ]);
        expect(arranger([c('7P'), c('7P'), c('7K')])).toBeNull();
        expect(
            arranger([c('7P'), c('7C'), c('7K'), c('7T'), fou()]),
        ).toBeNull();
    });

    it('range une suite dans l’ordre et comble les trous avec les fous', () => {
        expect(valeurs(arranger([c('6P'), c('4P'), c('5P')]))).toEqual([
            4, 5, 6,
        ]);
        const trouee = arranger([c('4P'), fou(), c('6P')]);
        expect(trouee?.genre).toBe('suite');
        expect(valeurs(trouee)).toEqual([4, 5, 6]);
        expect(trouee?.poses.map((pose) => estFou(pose.carte))).toEqual([
            false,
            true,
            false,
        ]);
        expect(valeurs(arranger([c('5P'), c('6P'), fou()]))).toEqual([5, 6, 7]);
    });

    it("place l'as en bas ou en haut, sans jamais faire le tour", () => {
        expect(valeurs(arranger([c('1P'), c('2P'), c('3P')]))).toEqual([
            1, 2, 3,
        ]);
        expect(valeurs(arranger([c('12P'), c('13P'), c('1P')]))).toEqual([
            12, 13, 14,
        ]);
        expect(valeurs(arranger([c('13P'), c('1P'), fou()]))).toEqual([
            12, 13, 14,
        ]);
        expect(arranger([c('13P'), c('1P'), c('2P')])).toBeNull();
        expect(valeurs(arranger([c('1P'), c('2P'), fou(), fou()]))).toEqual([
            1, 2, 3, 4,
        ]);
    });

    it('refuse trop peu de cartes, trop de fous ou des couleurs mêlées', () => {
        expect(arranger([c('4P'), c('5P')])).toBeNull();
        expect(arranger([c('4P'), fou(), fou()])).toBeNull();
        expect(arranger([c('4P'), c('5C'), c('6P')])).toBeNull();
        expect(arranger([c('4P'), c('9P'), fou()])).toBeNull();
        expect(arranger([c('4P'), c('4P'), c('5P')])).toBeNull();
    });

    it('place le fou à la position demandée dans une suite', () => {
        const bas = arranger([c('5P'), c('6P'), fou()], 4);
        expect(valeurs(bas)).toEqual([4, 5, 6]);
        expect(bas?.poses.map((pose) => estFou(pose.carte))).toEqual([
            true,
            false,
            false,
        ]);
        expect(valeurs(arranger([c('5P'), c('6P'), fou()], 5))).toEqual([
            5, 6, 7,
        ]);
        expect(valeurs(arranger([c('5P'), c('6P'), fou(), fou()], 4))).toEqual([
            4, 5, 6, 7,
        ]);
        expect(valeurs(arranger([c('5P'), c('6P'), fou(), fou()], 3))).toEqual([
            3, 4, 5, 6,
        ]);
        expect(valeurs(arranger([c('2P'), c('3P'), fou()], 1))).toEqual([
            1, 2, 3,
        ]);
        expect(valeurs(arranger([c('12P'), c('13P'), fou()], 11))).toEqual([
            11, 12, 13,
        ]);
        expect(valeurs(arranger([c('13P'), c('1P'), fou()], 12))).toEqual([
            12, 13, 14,
        ]);
        expect(arranger([c('7P'), c('7C'), fou()], 3)?.genre).toBe('groupe');
    });

    it('refuse une position que les cartes ne permettent pas', () => {
        expect(arranger([c('5P'), c('6P'), fou()], 0)).toBeNull();
        expect(arranger([c('5P'), c('6P'), fou()], 3)).toBeNull();
        expect(arranger([c('5P'), c('6P'), fou()], 6)).toBeNull();
        expect(arranger([c('5P'), c('6P'), fou()], 4.5)).toBeNull();
        expect(arranger([c('13P'), c('1P'), fou()], 13)).toBeNull();
        expect(arranger([c('4P'), c('9P'), fou()], 4)).toBeNull();
    });

    it('compte les points : figures 10, as 11 en haut et 1 en bas', () => {
        expect(pointsDeCombinaison(combinaisonDe('12P', '13P', '1P'))).toBe(31);
        expect(pointsDeCombinaison(combinaisonDe('1P', '2P', '3P'))).toBe(6);
        expect(pointsDeCombinaison(combinaisonDe('7P', '7C', '7K'))).toBe(21);
        expect(penalite([c('1P'), c('13C'), c('4K'), fou()])).toBe(45);
    });
});

describe('début de manche', () => {
    it('donne 13 cartes à chacun et retourne une carte', () => {
        const etat = jeu.creer(['a', 'b', 'c'], ALEA_FIXE) as EtatRami;
        expect(Object.values(etat.mains).map((main) => main.length)).toEqual([
            MAIN_RAMI,
            MAIN_RAMI,
            MAIN_RAMI,
        ]);
        expect(etat.defausse).toHaveLength(1);
        expect(etat.pioche).toHaveLength(108 - 3 * MAIN_RAMI - 1);
        expect(etat.phase).toBe('pioche');
        expect(jeu.attendus(etat)).toEqual(['a']);
        expect(jeu.classement(etat)).toBeNull();
        const main = etat.mains.a as CarteRami[];
        expect(
            main.some(estFou) ? estFou(main.at(-1) as CarteRami) : true,
        ).toBe(true);
    });
});

describe('piocher', () => {
    const depart = () =>
        etatDe({ phase: 'pioche', mains: { a: [c('5P')], b: [], c: [] } });

    it('prend la carte de la pioche ou celle de la défausse', () => {
        const etat = depart();
        const dePioche = suite(etat, 'a', {
            type: 'piocher',
            source: 'pioche',
        });
        expect(dePioche.mains.a).toHaveLength(2);
        expect(dePioche.pioche).toHaveLength(1);
        expect(dePioche.phase).toBe('jeu');
        expect(dePioche.dernier).toEqual({ joueur: 'a', action: 'pioche' });

        const deDefausse = suite(etat, 'a', {
            type: 'piocher',
            source: 'defausse',
        });
        expect(deDefausse.defausse).toEqual([]);
        expect(deDefausse.mains.a).toContain(etat.defausse[0]);
        expect(deDefausse.dernier).toEqual({ joueur: 'a', action: 'reprend' });
    });

    it('refuse un autre coup, une source inconnue ou une défausse vide', () => {
        const etat = depart();
        expect(refus(etat, 'b', { type: 'piocher', source: 'pioche' })).toBe(
            'pas_ton_tour',
        );
        expect(refus(etat, 'a', { type: 'defausser', carte: 'x' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', { type: 'piocher', source: 'poche' })).toBe(
            'coup_invalide',
        );
        expect(
            refus({ ...etat, defausse: [] }, 'a', {
                type: 'piocher',
                source: 'defausse',
            }),
        ).toBe('coup_invalide');
    });

    it('remélange la défausse quand la pioche est vide', () => {
        const dessus = c('4T');
        const ancienne = c('9C');
        const etat = suite(
            { ...depart(), pioche: [], defausse: [ancienne, dessus] },
            'a',
            { type: 'piocher', source: 'pioche' },
        );
        expect(etat.mains.a).toContain(ancienne);
        expect(etat.defausse).toEqual([dessus]);
        expect(
            refus({ ...depart(), pioche: [], defausse: [dessus] }, 'a', {
                type: 'piocher',
                source: 'pioche',
            }),
        ).toBe('pioche_vide');
    });
});

describe('étaler', () => {
    it('exige 51 points pour ouvrir, puis plus rien', () => {
        const haute = [c('12P'), c('13P'), c('1P')];
        const moyenne = [c('7P'), c('7C'), c('7K')];
        const petite = [c('2C'), c('3C'), c('4C')];
        const main = [...haute, ...moyenne, ...petite, c('9T')];
        const etat = etatDe({ mains: { a: main, b: [], c: [] } });

        expect(
            refus(etat, 'a', { type: 'etaler', combinaisons: [ids(haute)] }),
        ).toBe('ouverture_insuffisante');

        const ouvert = suite(etat, 'a', {
            type: 'etaler',
            combinaisons: [ids(haute), ids(moyenne)],
        });
        expect(ouvert.ouverts).toEqual(['a']);
        expect(ouvert.table).toHaveLength(2);
        expect(ouvert.mains.a).toHaveLength(4);
        expect(ouvert.dernier).toEqual({ joueur: 'a', action: 'etale' });

        const ensuite = suite(ouvert, 'a', {
            type: 'etaler',
            combinaisons: [ids(petite)],
        });
        expect(ensuite.table).toHaveLength(3);
        expect(ensuite.ouverts).toEqual(['a']);
    });

    it('compte l’ouverture et l’échange selon la valeur choisie pour le fou', () => {
        const neuf = c('9P');
        const dame = c('12P');
        const choisies = [c('10P'), c('11P'), fou()];
        const etat = etatDe({
            regles: { manches: 3, ouverture: 30 },
            mains: { a: [...choisies, neuf, dame, c('2K')], b: [], c: [] },
        });
        const etaler = (debuts: unknown) => ({
            type: 'etaler',
            combinaisons: [ids(choisies)],
            debuts,
        });

        expect(refus(etat, 'a', etaler([9]))).toBe('ouverture_insuffisante');
        expect(refus(etat, 'a', etaler([8]))).toBe('coup_invalide');
        for (const debuts of [undefined, 'haut', [null], [10]]) {
            const enHaut = suite(etat, 'a', etaler(debuts));
            expect(valeurs(enHaut.table[0] as Combinaison)).toEqual([
                10, 11, 12,
            ]);
        }

        const enBas = suite(
            { ...etat, regles: { manches: 3, ouverture: 29 } },
            'a',
            etaler([9]),
        );
        expect(valeurs(enBas.table[0] as Combinaison)).toEqual([9, 10, 11]);
        const echanger = (carte: CarteRami) => ({
            type: 'echanger',
            combinaison: 0,
            carte: carte.id,
        });
        expect(refus(enBas, 'a', echanger(dame))).toBe('coup_invalide');
        const repris = suite(enBas, 'a', echanger(neuf));
        expect(repris.table[0]?.poses[0]?.carte).toBe(neuf);
        expect(repris.mains.a?.filter(estFou)).toHaveLength(1);
    });

    it('refuse les demandes mal formées, invalides ou qui vident la main', () => {
        const suiteHaute = [c('12P'), c('13P'), c('1P')];
        const groupe = [c('10P'), c('10C'), c('10K')];
        const etat = etatDe({
            mains: { a: [...suiteHaute, ...groupe], b: [], c: [] },
        });
        const etaler = (combinaisons: unknown) =>
            refus(etat, 'a', { type: 'etaler', combinaisons });
        expect(etaler(undefined)).toBe('coup_invalide');
        expect(etaler([])).toBe('coup_invalide');
        expect(etaler(['12P'])).toBe('coup_invalide');
        expect(etaler([['inconnue', 'x', 'y']])).toBe('coup_invalide');
        expect(
            etaler([ids([suiteHaute[0], groupe[0], groupe[1]] as CarteRami[])]),
        ).toBe('coup_invalide');
        expect(etaler([ids(suiteHaute), ids(suiteHaute)])).toBe(
            'coup_invalide',
        );
        expect(etaler([ids(suiteHaute), ids(groupe)])).toBe('coup_invalide');
    });
});

describe('ajouter et échanger', () => {
    it('complète une combinaison de la table une fois ouvert', () => {
        const cinq = c('5P');
        const huit = c('8P');
        const garde = c('9T');
        const etat = etatDe({
            mains: { a: [cinq, huit, garde], b: [], c: [] },
        });
        const autre = combinaisonDe('10K', '10C', '10T');
        const table = [
            arranger([c('6P'), c('7P'), fou()]) as Combinaison,
            autre,
        ];
        const ouvert = { ...etat, table, ouverts: ['a'] };

        expect(
            refus({ ...ouvert, ouverts: [] }, 'a', {
                type: 'ajouter',
                combinaison: 0,
                cartes: [cinq.id],
            }),
        ).toBe('pas_ouvert');
        const ajouter = (combinaison: unknown, cartes: unknown) =>
            refus(ouvert, 'a', { type: 'ajouter', combinaison, cartes });
        expect(ajouter(3, [cinq.id])).toBe('coup_invalide');
        expect(ajouter('0', [cinq.id])).toBe('coup_invalide');
        expect(ajouter(0, [])).toBe('coup_invalide');
        expect(ajouter(0, ['inconnue'])).toBe('coup_invalide');
        expect(ajouter(0, [garde.id])).toBe('coup_invalide');
        expect(ajouter(0, [cinq.id, huit.id, garde.id])).toBe('coup_invalide');

        const apres = suite(ouvert, 'a', {
            type: 'ajouter',
            combinaison: 0,
            cartes: [cinq.id],
        });
        expect(valeurs(apres.table[0] as Combinaison)).toEqual([5, 6, 7, 8]);
        expect(apres.mains.a).toEqual([huit, garde]);
        expect(apres.table[1]).toBe(autre);
        expect(apres.dernier).toEqual({ joueur: 'a', action: 'ajoute' });
    });

    it('garde la valeur des fous déjà posés et place les nouveaux au choix', () => {
        const sept = c('7P');
        const huit = c('8P');
        const trois = c('3P');
        const septTrefle = c('7T');
        const nouveau = fou();
        const table = [
            arranger([c('5P'), c('6P'), fou()], 4) as Combinaison,
            arranger([c('5C'), c('6C'), fou()]) as Combinaison,
            arranger([c('12K'), c('13K'), fou()]) as Combinaison,
            combinaisonDe('7P', '7C', '7K'),
        ];
        const etat = etatDe({
            mains: {
                a: [sept, huit, trois, septTrefle, nouveau, c('2K')],
                b: [],
                c: [],
            },
            table,
            ouverts: ['a'],
        });
        const ajouter = (
            combinaison: number,
            cartes: CarteRami[],
            debut?: unknown,
        ) => ({ type: 'ajouter', combinaison, cartes: ids(cartes), debut });
        const apres = (
            combinaison: number,
            cartes: CarteRami[],
            debut?: unknown,
        ) =>
            valeurs(
                suite(etat, 'a', ajouter(combinaison, cartes, debut)).table[
                    combinaison
                ] as Combinaison,
            );

        expect(apres(0, [sept])).toEqual([4, 5, 6, 7]);
        expect(apres(0, [trois])).toEqual([3, 4, 5, 6]);
        expect(refus(etat, 'a', ajouter(0, [huit]))).toBe('coup_invalide');
        expect(apres(0, [nouveau])).toEqual([4, 5, 6, 7]);
        expect(apres(0, [nouveau], 'haut')).toEqual([4, 5, 6, 7]);
        expect(apres(0, [nouveau], 3)).toEqual([3, 4, 5, 6]);
        expect(refus(etat, 'a', ajouter(0, [nouveau], 5))).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', ajouter(0, [nouveau], 2))).toBe(
            'coup_invalide',
        );
        expect(apres(1, [nouveau])).toEqual([5, 6, 7, 8]);
        expect(apres(1, [nouveau], 4)).toEqual([4, 5, 6, 7]);
        expect(refus(etat, 'a', ajouter(1, [nouveau], 3.5))).toBe(
            'coup_invalide',
        );
        expect(apres(2, [nouveau])).toEqual([11, 12, 13, 14]);
        expect(apres(3, [septTrefle], 4)).toEqual([7, 7, 7, 7]);
        expect(refus(etat, 'a', ajouter(3, [huit]))).toBe('coup_invalide');

        const basse = {
            ...etat,
            table: [arranger([c('2P'), c('3P'), fou()], 1) as Combinaison],
        };
        expect(refus(basse, 'a', ajouter(0, [nouveau], 0))).toBe(
            'coup_invalide',
        );
        expect(
            valeurs(
                suite(basse, 'a', ajouter(0, [nouveau]))
                    .table[0] as Combinaison,
            ),
        ).toEqual([1, 2, 3, 4]);
    });

    it('reprend un fou en le remplaçant par la carte qu’il représente', () => {
        const huit = c('8P');
        const mauvaise = c('8C');
        const septTrefle = c('7T');
        const septPique = c('7P');
        const garde = c('2K');
        const table = [
            arranger([c('6P'), c('7P'), fou()]) as Combinaison,
            arranger([c('7P'), c('7C'), fou()]) as Combinaison,
            arranger([c('12K'), c('13K'), fou()]) as Combinaison,
        ];
        const as = c('1K');
        const main = [huit, mauvaise, septTrefle, septPique, as, garde, fou()];
        const etat = etatDe({
            mains: { a: main, b: [], c: [] },
            table,
            ouverts: ['a'],
        });
        const echanger = (combinaison: unknown, carte: CarteRami) => ({
            type: 'echanger',
            combinaison,
            carte: carte.id,
        });

        expect(refus({ ...etat, ouverts: [] }, 'a', echanger(0, huit))).toBe(
            'pas_ouvert',
        );
        expect(refus(etat, 'a', echanger(9, huit))).toBe('coup_invalide');
        expect(refus(etat, 'a', echanger('zéro', huit))).toBe('coup_invalide');
        expect(refus(etat, 'a', echanger(0, mauvaise))).toBe('coup_invalide');
        expect(refus(etat, 'a', echanger(1, septPique))).toBe('coup_invalide');
        expect(refus(etat, 'a', echanger(0, main[6] as CarteRami))).toBe(
            'coup_invalide',
        );
        expect(
            refus(etat, 'a', { type: 'echanger', combinaison: 0, carte: 'x' }),
        ).toBe('coup_invalide');

        const enSuite = suite(etat, 'a', echanger(0, huit));
        expect(enSuite.table[0]?.poses.map((pose) => pose.carte)).toContain(
            huit,
        );
        expect(enSuite.mains.a?.filter(estFou)).toHaveLength(2);
        expect(enSuite.dernier).toEqual({ joueur: 'a', action: 'echange' });

        const enGroupe = suite(etat, 'a', echanger(1, septTrefle));
        expect(
            enGroupe.table[1]?.poses.every((pose) => !estFou(pose.carte)),
        ).toBe(true);
        const enHaut = suite(etat, 'a', echanger(2, as));
        expect(enHaut.table[2]?.poses.at(-1)?.carte).toBe(as);
    });
});

describe('défausser et finir', () => {
    it('passe la main au joueur suivant', () => {
        const jetee = c('9T');
        const etat = suite(
            etatDe({ mains: { a: [jetee, c('2K')], b: [], c: [] } }),
            'a',
            { type: 'defausser', carte: jetee.id },
        );
        expect(etat.defausse.at(-1)).toBe(jetee);
        expect(etat.tour).toBe('b');
        expect(etat.phase).toBe('pioche');
        expect(etat.dernier).toEqual({ joueur: 'a', action: 'jette' });
        expect(refus(etat, 'b', { type: 'defausser', carte: 'x' })).toBe(
            'coup_invalide',
        );
    });

    it('refuse une carte absente ou un coup inconnu', () => {
        const etat = etatDe({ mains: { a: [c('9T')], b: [], c: [] } });
        expect(refus(etat, 'a', { type: 'defausser', carte: 'x' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', { type: 'tricher' })).toBe('coup_invalide');
    });

    it('termine la manche, compte les cartes des autres et redistribue', () => {
        const derniere = c('9T');
        const etat = suite(
            etatDe({
                mains: { a: [derniere], b: [c('13P'), fou()], c: [c('4K')] },
            }),
            'a',
            { type: 'defausser', carte: derniere.id },
        );
        expect(etat.manche).toBe(2);
        expect(etat.scores).toEqual({ a: 0, b: 30, c: 4 });
        expect(etat.phase).toBe('pioche');
        expect(etat.tour).toBe('b');
        expect(etat.table).toEqual([]);
        expect(etat.mains.a).toHaveLength(MAIN_RAMI);
        expect(etat.dernier).toEqual({ joueur: 'a', action: 'jette' });
    });

    it('classe du plus petit total au plus grand après la dernière manche', () => {
        const derniere = c('9T');
        const etat = suite(
            etatDe({
                manche: MANCHES_RAMI,
                mains: { a: [derniere], b: [c('13P')], c: [c('4K')] },
                scores: { a: 40, b: 5, c: 20 },
            }),
            'a',
            { type: 'defausser', carte: derniere.id },
        );
        expect(etat.phase).toBe('fini');
        expect(etat.scores).toEqual({ a: 40, b: 15, c: 24 });
        expect(jeu.classement(etat)).toEqual(['b', 'c', 'a']);
        expect(jeu.attendus(etat)).toEqual([]);
        expect(refus(etat, 'b', { type: 'piocher', source: 'pioche' })).toBe(
            'partie_terminee',
        );
    });
});

describe('vues et coup automatique', () => {
    it('montre la table à tous et la main à son joueur', () => {
        const main = [c('5P')];
        const etat = etatDe({ mains: { a: main, b: [c('2P')], c: [] } });
        expect(jeu.vuePublique(etat)).toEqual({
            manche: 1,
            manches: MANCHES_RAMI,
            phase: 'jeu',
            tour: 'a',
            table: [],
            defausse: etat.defausse[0],
            pioche: 2,
            tailles: { a: 1, b: 1, c: 0 },
            ouverts: [],
            scores: { a: 0, b: 0, c: 0 },
            ouverture: OUVERTURE,
            dernier: null,
        });
        expect(jeu.vuePublique({ ...etat, defausse: [] })).toMatchObject({
            defausse: null,
        });
        expect(jeu.vuePrivee(etat, 'a')).toEqual({ main });
        expect(jeu.vuePrivee(etat, 'inconnu')).toEqual({ main: [] });
    });

    it('pioche, puis jette sa carte la plus coûteuse', () => {
        const roi = c('13P');
        const etat = etatDe({
            mains: { a: [c('2P'), roi, c('5K')], b: [], c: [] },
        });
        expect(
            jeu.coupAutomatique?.({ ...etat, phase: 'pioche' }, 'a'),
        ).toEqual({
            type: 'piocher',
            source: 'pioche',
        });
        expect(
            jeu.coupAutomatique?.(
                { ...etat, phase: 'pioche', pioche: [], defausse: [c('4T')] },
                'a',
            ),
        ).toEqual({ type: 'piocher', source: 'defausse' });
        expect(jeu.coupAutomatique?.(etat, 'a')).toEqual({
            type: 'defausser',
            carte: roi.id,
        });
        expect(
            jeu.coupAutomatique?.({ ...etat, mains: { a: [] } }, 'a'),
        ).toEqual({ type: 'defausser', carte: undefined });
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
        const reglages = { manches: 1, ouverture: 30 };
        const etat = jeu.creer(
            ['a', 'b', 'c', 'd', 'e'].slice(0, jeu.joueursMin),
            { entier: () => 0 },
            reglages,
        ) as { regles: unknown };
        expect(etat.regles).toEqual(reglages);
    });
});
