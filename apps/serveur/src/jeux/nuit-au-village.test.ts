import { describe, expect, it } from 'vitest';
import { ARBITRE, type Alea } from './jeu.ts';
import {
    DELAIS_VILLAGE,
    DELAI_ROLE_ABSENT_MS,
    type EtatVillage,
    type Mort,
    composer,
    nuitAuVillage as jeu,
} from './nuit-au-village.ts';

const ALEA_FIXE: Alea = { entier: () => 0 };
const TEMPS = { type: 'temps' };
const TOUS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

function etatDe(surcharge: Partial<EtatVillage> = {}): EtatVillage {
    return {
        regles: { rythme: 100 },
        ordre: TOUS,
        roles: {
            a: 'loup',
            b: 'loup',
            c: 'voyante',
            d: 'sorciere',
            e: 'chasseur',
            f: 'villageois',
            g: 'villageois',
        },
        vivants: TOUS,
        phase: 'loups',
        nuit: 1,
        prets: [],
        votesLoups: {},
        victime: null,
        potions: { vie: true, mort: true },
        visions: [],
        morts: [],
        annonce: [],
        votes: {},
        tireur: null,
        retour: 'debat',
        gagnants: null,
        ...surcharge,
    };
}

function suite(etat: EtatVillage, joueur: string, coup: unknown): EtatVillage {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    if ('erreur' in tour) {
        throw new Error(`Refus inattendu : ${tour.erreur}`);
    }
    return tour.etat as EtatVillage;
}

function refus(
    etat: EtatVillage,
    joueur: string,
    coup: unknown,
): string | null {
    const tour = jeu.jouer(etat, joueur, coup, ALEA_FIXE);
    return 'erreur' in tour ? tour.erreur : null;
}

function enchainer(etat: EtatVillage, coups: [string, object][]): EtatVillage {
    return coups.reduce(
        (courant, [joueur, coup]) => suite(courant, joueur, coup),
        etat,
    );
}

const sans = (...partis: string[]) =>
    TOUS.filter((joueur) => !partis.includes(joueur));
const mort = (joueur: string, cause: Mort['cause']): Mort => ({
    joueur,
    role: etatDe().roles[joueur] as Mort['role'],
    cause,
});
const voter = (cible: unknown) => ({ type: 'voter', cible });

describe('distribution des rôles', () => {
    it('adapte la composition au nombre de joueurs', () => {
        const compte = (nombre: number) => {
            const roles = composer(nombre);
            return [
                'loup',
                'voyante',
                'sorciere',
                'chasseur',
                'villageois',
            ].map((role) => roles.filter((autre) => autre === role).length);
        };
        expect(compte(5)).toEqual([1, 1, 0, 0, 3]);
        expect(compte(6)).toEqual([2, 1, 1, 0, 2]);
        expect(compte(7)).toEqual([2, 1, 1, 1, 2]);
        expect(compte(9)).toEqual([3, 1, 1, 1, 3]);
        expect(compte(12)).toEqual([3, 1, 1, 1, 6]);
    });

    it('donne un rôle secret à chacun et attend que tous soient prêts', () => {
        const etat = jeu.creer(TOUS, ALEA_FIXE) as EtatVillage;
        expect(Object.values(etat.roles).sort()).toEqual(composer(7).sort());
        expect(etat.phase).toBe('roles');
        expect(jeu.attendus(etat)).toEqual(TOUS);
        expect(jeu.classement(etat)).toBeNull();
        expect(jeu.echeance?.(etat)).toEqual({
            cle: 'roles-0-0',
            delaiMs: DELAIS_VILLAGE.roles,
            joueur: ARBITRE,
            coup: TEMPS,
        });
        expect(jeu.coupAutomatique?.(etat, 'a')).toEqual({ type: 'pret' });
        expect(refus(etat, 'a', { type: 'dormir' })).toBe('coup_invalide');
        expect(refus(etat, ARBITRE, { type: 'suite' })).toBe('coup_invalide');
        const un = suite(etat, 'a', { type: 'pret' });
        expect(un.phase).toBe('roles');
        expect(refus(un, 'a', { type: 'pret' })).toBe('pas_ton_tour');
        const nuit = enchainer(
            un,
            sans('a').map((joueur) => [joueur, { type: 'pret' }]),
        );
        expect(nuit).toMatchObject({ phase: 'voyante', nuit: 1, prets: [] });
        expect(suite(etat, ARBITRE, TEMPS).phase).toBe('voyante');
    });

    it('ne montre à chacun que ce que son rôle lui permet', () => {
        const etat = etatDe({
            phase: 'sorciere',
            victime: 'f',
            votesLoups: { a: 'f' },
            visions: [{ cible: 'a', role: 'loup' }],
        });
        expect(jeu.vuePrivee(etat, 'a')).toEqual({
            role: 'loup',
            meute: ['a', 'b'],
            votesLoups: { a: 'f' },
            visions: [],
            potions: null,
            victime: null,
        });
        expect(jeu.vuePrivee(etat, 'c')).toMatchObject({
            role: 'voyante',
            meute: [],
            visions: [{ cible: 'a', role: 'loup' }],
        });
        expect(jeu.vuePrivee(etat, 'd')).toMatchObject({
            role: 'sorciere',
            potions: { vie: true, mort: true },
            victime: 'f',
        });
        expect(jeu.vuePrivee({ ...etat, phase: 'aube' }, 'd')).toMatchObject({
            victime: null,
        });
        expect(jeu.vuePrivee(etat, 'tele')).toMatchObject({
            role: null,
            meute: [],
        });
        expect(jeu.vuePublique(etat)).toMatchObject({
            phase: 'sorciere',
            vivants: TOUS,
            votes: null,
            roles: null,
            composition: composer(7),
        });
    });
});

describe('nuit', () => {
    it('laisse la voyante sonder un joueur', () => {
        const etat = etatDe({ phase: 'voyante' });
        expect(jeu.attendus(etat)).toEqual(['c']);
        expect(jeu.echeance?.(etat)?.delaiMs).toBe(DELAIS_VILLAGE.voyante);
        expect(refus(etat, 'a', { type: 'sonder', cible: 'b' })).toBe(
            'pas_ton_tour',
        );
        expect(refus(etat, 'c', { type: 'viser', cible: 'a' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'c', { type: 'sonder', cible: 'c' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'c', { type: 'sonder', cible: 'z' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'c', { type: 'sonder', cible: 4 })).toBe(
            'coup_invalide',
        );
        const vu = suite(etat, 'c', { type: 'sonder', cible: 'a' });
        expect(vu.visions).toEqual([{ cible: 'a', role: 'loup' }]);
        expect(vu.phase).toBe('loups');
        expect(suite(etat, ARBITRE, TEMPS).phase).toBe('loups');
    });

    it('garde le rythme de la nuit quand la voyante est morte', () => {
        const etat = etatDe({ phase: 'voyante', vivants: sans('c') });
        expect(jeu.attendus(etat)).toEqual([]);
        expect(jeu.echeance?.(etat)?.delaiMs).toBe(DELAI_ROLE_ABSENT_MS);
        expect(
            jeu.echeance?.(etatDe({ phase: 'sorciere', vivants: sans('d') }))
                ?.delaiMs,
        ).toBe(DELAI_ROLE_ABSENT_MS);
    });

    it('fait choisir une victime aux loups', () => {
        const etat = etatDe();
        expect(jeu.attendus(etat)).toEqual(['a', 'b']);
        expect(refus(etat, 'c', { type: 'devorer', cible: 'f' })).toBe(
            'pas_ton_tour',
        );
        expect(refus(etat, 'a', { type: 'mordre', cible: 'f' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', { type: 'devorer', cible: 'b' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', { type: 'devorer', cible: 'z' })).toBe(
            'coup_invalide',
        );
        const un = suite(etat, 'a', { type: 'devorer', cible: 'g' });
        expect(un.votesLoups).toEqual({ a: 'g' });
        expect(refus(un, 'a', { type: 'devorer', cible: 'f' })).toBe(
            'pas_ton_tour',
        );
        expect(suite(un, 'b', { type: 'devorer', cible: 'g' })).toMatchObject({
            phase: 'sorciere',
            victime: 'g',
        });
        expect(suite(un, 'b', { type: 'devorer', cible: 'f' }).victime).toBe(
            'f',
        );
        expect(suite(un, ARBITRE, TEMPS).victime).toBe('g');
        expect(suite(etat, ARBITRE, TEMPS)).toMatchObject({
            phase: 'sorciere',
            victime: null,
        });
    });

    it('donne à la sorcière une potion de vie et une de mort', () => {
        const etat = etatDe({ phase: 'sorciere', victime: 'f' });
        expect(jeu.attendus(etat)).toEqual(['d']);
        const potion = (contenu: object, depart = etat) =>
            refus(depart, 'd', { type: 'potion', ...contenu });
        expect(refus(etat, 'a', { type: 'potion' })).toBe('pas_ton_tour');
        expect(refus(etat, 'd', { type: 'sort' })).toBe('coup_invalide');
        expect(potion({ poison: 'd' })).toBe('coup_invalide');
        expect(potion({ poison: 'z' })).toBe('coup_invalide');
        expect(potion({ poison: 3 })).toBe('coup_invalide');
        expect(
            potion(
                { sauver: true },
                { ...etat, potions: { vie: false, mort: true } },
            ),
        ).toBe('coup_invalide');
        expect(potion({ sauver: true }, { ...etat, victime: null })).toBe(
            'coup_invalide',
        );
        expect(
            potion(
                { poison: 'a' },
                { ...etat, potions: { vie: true, mort: false } },
            ),
        ).toBe('coup_invalide');

        const rien = suite(etat, 'd', { type: 'potion', poison: null });
        expect(rien).toMatchObject({
            phase: 'aube',
            annonce: ['f'],
            vivants: sans('f'),
            morts: [mort('f', 'loups')],
            potions: { vie: true, mort: true },
        });
        const sauve = suite(etat, 'd', { type: 'potion', sauver: true });
        expect(sauve).toMatchObject({
            annonce: [],
            vivants: TOUS,
            potions: { vie: false, mort: true },
        });
        const double = suite(etat, 'd', { type: 'potion', poison: 'a' });
        expect(double).toMatchObject({
            annonce: ['f', 'a'],
            morts: [mort('f', 'loups'), mort('a', 'poison')],
            potions: { vie: true, mort: false },
        });
        expect(suite(etat, 'd', { type: 'potion', poison: 'f' }).morts).toEqual(
            [mort('f', 'poison')],
        );
        expect(suite(etat, ARBITRE, TEMPS).annonce).toEqual(['f']);
    });
});

describe('jour', () => {
    const aube = (surcharge: Partial<EtatVillage> = {}) =>
        etatDe({
            phase: 'aube',
            vivants: sans('f'),
            morts: [mort('f', 'loups')],
            annonce: ['f'],
            ...surcharge,
        });

    it('annonce les morts de la nuit puis ouvre le débat', () => {
        const etat = aube();
        expect(jeu.attendus(etat)).toEqual(TOUS);
        expect(jeu.coupAutomatique?.(etat, 'a')).toEqual({ type: 'suite' });
        expect(jeu.echeance?.(etat)).toEqual({
            cle: 'aube-1-1',
            delaiMs: DELAIS_VILLAGE.aube,
            joueur: ARBITRE,
            coup: TEMPS,
        });
        expect(refus(etat, 'intrus', { type: 'suite' })).toBe('pas_ton_tour');
        expect(refus(etat, 'a', { type: 'pret' })).toBe('coup_invalide');
        expect(suite(etat, 'f', { type: 'suite' })).toMatchObject({
            phase: 'debat',
            prets: [],
        });
        expect(suite(etat, ARBITRE, TEMPS).phase).toBe('debat');
    });

    it('laisse le chasseur tirer en mourant', () => {
        const etat = suite(
            aube({
                vivants: sans('e'),
                morts: [mort('e', 'loups')],
                annonce: ['e'],
            }),
            'a',
            { type: 'suite' },
        );
        expect(etat).toMatchObject({
            phase: 'chasseur',
            tireur: 'e',
            retour: 'debat',
        });
        expect(jeu.attendus(etat)).toEqual(['e']);
        expect(refus(etat, 'a', { type: 'tirer', cible: 'f' })).toBe(
            'pas_ton_tour',
        );
        expect(refus(etat, 'e', { type: 'viser', cible: 'a' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'e', { type: 'tirer', cible: 'e' })).toBe(
            'coup_invalide',
        );
        const tir = suite(etat, 'e', { type: 'tirer', cible: 'a' });
        expect(tir).toMatchObject({
            phase: 'debat',
            tireur: null,
            annonce: ['a'],
            morts: [mort('e', 'loups'), mort('a', 'chasseur')],
        });
        expect(suite(etat, ARBITRE, TEMPS)).toMatchObject({
            phase: 'debat',
            vivants: sans('e'),
            tireur: null,
        });
    });

    it('passe au vote quand la majorité des vivants le demande', () => {
        const etat = etatDe({ phase: 'debat', vivants: sans('f') });
        expect(jeu.attendus(etat)).toEqual(sans('f'));
        expect(jeu.coupAutomatique?.(etat, 'a')).toBeNull();
        expect(refus(etat, 'f', { type: 'pret' })).toBe('pas_ton_tour');
        expect(refus(etat, 'a', { type: 'suite' })).toBe('coup_invalide');
        const trois = enchainer(etat, [
            ['a', { type: 'pret' }],
            ['b', { type: 'pret' }],
            ['c', { type: 'pret' }],
        ]);
        expect(trois.phase).toBe('debat');
        expect(suite(trois, 'd', { type: 'pret' }).phase).toBe('vote');
        expect(suite(etat, ARBITRE, TEMPS).phase).toBe('vote');
    });

    it('élimine le joueur le plus désigné, personne en cas d’égalité', () => {
        const etat = etatDe({ phase: 'vote', vivants: ['a', 'c', 'd', 'g'] });
        expect(refus(etat, 'b', voter('a'))).toBe('pas_ton_tour');
        expect(refus(etat, 'a', { type: 'crier', cible: 'c' })).toBe(
            'coup_invalide',
        );
        expect(refus(etat, 'a', voter('a'))).toBe('coup_invalide');
        expect(refus(etat, 'a', voter('b'))).toBe('coup_invalide');
        const trois = enchainer(etat, [
            ['a', voter('c')],
            ['c', voter('a')],
            ['d', voter('a')],
        ]);
        expect(trois.phase).toBe('vote');
        expect(jeu.attendus(trois)).toEqual(['g']);
        expect(jeu.vuePublique(trois)).toMatchObject({
            votants: ['a', 'c', 'd'],
            votes: null,
        });
        const verdict = suite(trois, 'g', voter('c'));
        expect(verdict.phase).toBe('verdict');
        expect(verdict.annonce).toEqual([]);
        expect(verdict.vivants).toEqual(['a', 'c', 'd', 'g']);
        const tranche = suite(trois, 'g', voter('a'));
        expect(tranche).toMatchObject({
            phase: 'verdict',
            annonce: ['a'],
            vivants: ['c', 'd', 'g'],
        });
        expect(jeu.vuePublique(tranche)).toMatchObject({
            votes: { a: 'c', c: 'a', d: 'a', g: 'a' },
        });
        expect(suite(trois, ARBITRE, TEMPS).annonce).toEqual(['a']);
        expect(suite(etat, ARBITRE, TEMPS).annonce).toEqual([]);
    });

    it('rouvre la nuit après le verdict, chasseur compris', () => {
        const verdict = etatDe({
            phase: 'verdict',
            vivants: sans('f', 'g'),
            morts: [mort('f', 'loups'), mort('g', 'vote')],
            annonce: ['g'],
            votes: { a: 'g' },
        });
        expect(suite(verdict, 'a', { type: 'suite' })).toMatchObject({
            phase: 'voyante',
            nuit: 2,
            votes: {},
            annonce: ['g'],
        });
        const chasseur = suite(
            { ...verdict, vivants: sans('f', 'e'), annonce: ['e'] },
            ARBITRE,
            TEMPS,
        );
        expect(chasseur).toMatchObject({ phase: 'chasseur', retour: 'nuit' });
        expect(
            suite(chasseur, 'e', { type: 'tirer', cible: 'a' }),
        ).toMatchObject({ phase: 'voyante', nuit: 2, annonce: ['a'] });
    });
});

describe('fin de partie', () => {
    it('donne la victoire au village quand il n’y a plus de loup', () => {
        const etat = suite(
            etatDe({
                phase: 'verdict',
                vivants: ['c', 'f', 'g'],
                morts: [
                    mort('b', 'vote'),
                    mort('d', 'loups'),
                    mort('e', 'loups'),
                    mort('a', 'vote'),
                ],
                annonce: ['a'],
            }),
            'c',
            { type: 'suite' },
        );
        expect(etat).toMatchObject({ phase: 'fini', gagnants: 'village' });
        expect(jeu.classement(etat)).toEqual([
            'c',
            'f',
            'g',
            'd',
            'e',
            'a',
            'b',
        ]);
        expect(jeu.attendus(etat)).toEqual([]);
        expect(jeu.echeance?.(etat)).toBeNull();
        expect(refus(etat, 'a', { type: 'suite' })).toBe('partie_terminee');
        expect(jeu.vuePublique(etat)).toMatchObject({
            roles: etat.roles,
            gagnants: 'village',
        });
    });

    it('donne la victoire aux loups dès qu’ils sont aussi nombreux que les autres', () => {
        const etat = suite(
            etatDe({
                phase: 'aube',
                vivants: ['a', 'b', 'c', 'g'],
                annonce: ['f'],
            }),
            ARBITRE,
            TEMPS,
        );
        expect(etat).toMatchObject({ phase: 'fini', gagnants: 'loups' });
        expect(jeu.classement(etat)).toEqual([
            'a',
            'b',
            'c',
            'g',
            'd',
            'e',
            'f',
        ]);
    });
});

describe('rythme', () => {
    it('allonge ou raccourcit les délais selon le réglage', () => {
        const etat = etatDe({ regles: { rythme: 200 } });
        const normal = etatDe();
        expect(jeu.echeance?.(etat)?.delaiMs).toBe(
            (jeu.echeance?.(normal)?.delaiMs as number) * 2,
        );
    });
});
