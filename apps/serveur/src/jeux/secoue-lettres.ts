import { estUnMot, normaliserMot } from '../dictionnaire.ts';
import { melanger } from './cartes.ts';
import {
    ARBITRE,
    type Alea,
    type Echeance,
    type Tour,
    definirJeu,
    lireChamp,
} from './jeu.ts';

export const COTE = 4;
export const MANCHES_SECOUE = 3;
export const LETTRES_MIN = 3;
export const DELAI_RECHERCHE_MS = 180_000;
export const DELAI_RESULTATS_MS = 45_000;

export const DES = [
    'ETUKNO',
    'EVGTIN',
    'DECAMP',
    'IELRUW',
    'EHIFSE',
    'RECALS',
    'ENTDOS',
    'OFXRIA',
    'NAVEDZ',
    'EIOATA',
    'GLENYU',
    'BMAQJO',
    'TLIBRA',
    'SPULTE',
    'AIMSOR',
    'ENHRIS',
];

export interface EtatSecoue {
    ordre: string[];
    phase: 'recherche' | 'resultats' | 'fini';
    manche: number;
    grille: string[];
    trouves: Record<string, string[]>;
    prets: string[];
    points: Record<string, number>;
    gains: Record<string, number>;
}

export function pointsDuMot(mot: string): number {
    if (mot.length <= 4) {
        return 1;
    }
    if (mot.length <= 6) {
        return mot.length - 3;
    }
    return mot.length === 7 ? 5 : 11;
}

function voisines(a: number, b: number): boolean {
    return (
        a !== b &&
        Math.abs((a % COTE) - (b % COTE)) <= 1 &&
        Math.abs(Math.floor(a / COTE) - Math.floor(b / COTE)) <= 1
    );
}

export function estSurLaGrille(grille: string[], mot: string): boolean {
    const chercher = (rang: number, chemin: number[]): boolean =>
        rang === mot.length ||
        grille.some(
            (lettre, position) =>
                lettre === mot[rang] &&
                !chemin.includes(position) &&
                (chemin.length === 0 ||
                    voisines(chemin.at(-1) as number, position)) &&
                chercher(rang + 1, [...chemin, position]),
        );
    return chercher(0, []);
}

function secouer(alea: Alea): string[] {
    return melanger(DES, alea).map(
        (de) => de[alea.entier(de.length)] as string,
    );
}

function nouvelleManche(etat: EtatSecoue, alea: Alea): EtatSecoue {
    return {
        ...etat,
        phase: 'recherche',
        manche: etat.manche + 1,
        grille: secouer(alea),
        trouves: Object.fromEntries(etat.ordre.map((joueur) => [joueur, []])),
        prets: [],
        gains: {},
    };
}

function estCommun(etat: EtatSecoue, mot: string): boolean {
    return (
        etat.ordre.filter((joueur) =>
            (etat.trouves[joueur] as string[]).includes(mot),
        ).length > 1
    );
}

function conclure(etat: EtatSecoue): EtatSecoue {
    const gains = Object.fromEntries(
        etat.ordre.map((joueur) => [
            joueur,
            (etat.trouves[joueur] as string[])
                .filter((mot) => !estCommun(etat, mot))
                .reduce((somme, mot) => somme + pointsDuMot(mot), 0),
        ]),
    );
    return {
        ...etat,
        phase: 'resultats',
        gains,
        points: Object.fromEntries(
            etat.ordre.map((joueur) => [
                joueur,
                (etat.points[joueur] as number) + (gains[joueur] as number),
            ]),
        ),
    };
}

function chercher(
    etat: EtatSecoue,
    joueur: string,
    coup: unknown,
): Tour<EtatSecoue> {
    const type = lireChamp(coup, 'type');
    if (type === 'terminer') {
        const prets = [...etat.prets, joueur];
        return {
            etat:
                prets.length === etat.ordre.length
                    ? conclure({ ...etat, prets })
                    : { ...etat, prets },
        };
    }
    const saisie = lireChamp(coup, 'mot');
    if (type !== 'proposer' || typeof saisie !== 'string') {
        return { erreur: 'coup_invalide' };
    }
    const mot = normaliserMot(saisie);
    const trouves = etat.trouves[joueur] as string[];
    if (mot.length < LETTRES_MIN) {
        return { erreur: 'mot_trop_court' };
    }
    if (trouves.includes(mot)) {
        return { erreur: 'deja_trouve' };
    }
    if (!estSurLaGrille(etat.grille, mot)) {
        return { erreur: 'pas_sur_la_grille' };
    }
    if (!estUnMot(mot)) {
        return { erreur: 'mot_inconnu' };
    }
    return {
        etat: {
            ...etat,
            trouves: { ...etat.trouves, [joueur]: [...trouves, mot] },
        },
    };
}

function jouer(
    etat: EtatSecoue,
    joueur: string,
    coup: unknown,
    alea: Alea,
): Tour<EtatSecoue> {
    const type = lireChamp(coup, 'type');
    if (etat.phase === 'fini') {
        return { erreur: 'partie_terminee' };
    }
    if (etat.phase === 'recherche' && joueur === ARBITRE) {
        return type === 'temps'
            ? { etat: conclure(etat) }
            : { erreur: 'coup_invalide' };
    }
    if (joueur !== ARBITRE && !etat.ordre.includes(joueur)) {
        return { erreur: 'pas_ton_tour' };
    }
    if (etat.phase === 'recherche') {
        return etat.prets.includes(joueur)
            ? { erreur: 'pas_ton_tour' }
            : chercher(etat, joueur, coup);
    }
    if (type !== 'suite') {
        return { erreur: 'coup_invalide' };
    }
    return {
        etat:
            etat.manche === MANCHES_SECOUE
                ? { ...etat, phase: 'fini' }
                : nouvelleManche(etat, alea),
    };
}

function attendus(etat: EtatSecoue): string[] {
    if (etat.phase === 'recherche') {
        return etat.ordre.filter((joueur) => !etat.prets.includes(joueur));
    }
    return etat.phase === 'resultats' ? etat.ordre : [];
}

function echeance(etat: EtatSecoue): Echeance | null {
    if (etat.phase === 'recherche') {
        return {
            cle: `recherche-${String(etat.manche)}`,
            delaiMs: DELAI_RECHERCHE_MS,
            joueur: ARBITRE,
            coup: { type: 'temps' },
        };
    }
    if (etat.phase === 'resultats') {
        return {
            cle: `resultats-${String(etat.manche)}`,
            delaiMs: DELAI_RESULTATS_MS,
            joueur: ARBITRE,
            coup: { type: 'suite' },
        };
    }
    return null;
}

export const secoueLettres = definirJeu<EtatSecoue>({
    id: 'secoue-lettres',
    nom: 'Secoue-Lettres',
    joueursMin: 1,
    joueursMax: 8,
    creer: (joueurs, alea) =>
        nouvelleManche(
            {
                ordre: joueurs,
                phase: 'recherche',
                manche: 0,
                grille: [],
                trouves: {},
                prets: [],
                points: Object.fromEntries(
                    joueurs.map((joueur) => [joueur, 0]),
                ),
                gains: {},
            },
            alea,
        ),
    jouer,
    attendus,
    classement: (etat) =>
        etat.phase === 'fini'
            ? [...etat.ordre].sort(
                  (a, b) =>
                      (etat.points[b] as number) - (etat.points[a] as number),
              )
            : null,
    vuePublique: (etat) => ({
        phase: etat.phase,
        manche: etat.manche,
        manches: MANCHES_SECOUE,
        grille: etat.grille,
        prets: etat.prets,
        nombres: Object.fromEntries(
            etat.ordre.map((joueur) => [
                joueur,
                (etat.trouves[joueur] as string[]).length,
            ]),
        ),
        points: etat.points,
        gains: etat.gains,
        mots:
            etat.phase === 'recherche'
                ? null
                : Object.fromEntries(
                      etat.ordre.map((joueur) => [
                          joueur,
                          (etat.trouves[joueur] as string[]).map((mot) => ({
                              mot,
                              points: estCommun(etat, mot)
                                  ? 0
                                  : pointsDuMot(mot),
                          })),
                      ]),
                  ),
    }),
    vuePrivee: (etat, joueur) => ({ mots: etat.trouves[joueur] ?? [] }),
    coupAutomatique: (etat) => ({
        type: etat.phase === 'recherche' ? 'terminer' : 'suite',
    }),
    echeance,
});
