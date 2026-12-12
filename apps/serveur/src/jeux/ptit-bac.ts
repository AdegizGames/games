import { cleDeMot, commencePar } from './abece-choc.ts';
import { melanger } from './cartes.ts';
import {
    ARBITRE,
    type Alea,
    type DemandeArbitrage,
    type Echeance,
    type Tour,
    definirJeu,
    lireChamp,
    type OptionJeu,
    type Reglages,
    lireReglages,
} from './jeu.ts';
import { LISTES } from './listes.ts';

export const CATEGORIES_PAR_MANCHE = 12;
export const MANCHES_BAC = 3;
export const REPONSE_MAX = 40;
export const DELAI_ECRITURE_MS = 180_000;
export const DELAI_VOTE_BAC_MS = 90_000;
export const DELAI_RESULTATS_BAC_MS = 90_000;
export const LETTRES_BAC = [...'ABCDEFGHIJLMNOPRSTV'];

export type EtatReponse =
    'vide' | 'hors_lettre' | 'refusee' | 'doublon' | 'valide';

export const REGLAGES: OptionJeu[] = [
    {
        id: 'manches',
        nom: 'Manches',
        choix: [
            { valeur: 1, nom: '1' },
            { valeur: 3, nom: '3' },
            { valeur: 5, nom: '5' },
        ],
        defaut: MANCHES_BAC,
    },
    {
        id: 'duree',
        nom: 'Temps d’écriture',
        choix: [
            { valeur: 120000, nom: '2 min' },
            { valeur: 180000, nom: '3 min' },
            { valeur: 300000, nom: '5 min' },
        ],
        defaut: DELAI_ECRITURE_MS,
    },
    {
        id: 'categories',
        nom: 'Catégories',
        choix: [
            { valeur: 6, nom: '6' },
            { valeur: 9, nom: '9' },
            { valeur: 12, nom: '12' },
        ],
        defaut: CATEGORIES_PAR_MANCHE,
    },
];

export interface EtatBac {
    regles: Reglages;
    ordre: string[];
    phase: 'ecriture' | 'jugement' | 'vote' | 'resultats' | 'fini';
    manche: number;
    lettre: string;
    lettresVues: string[];
    categories: string[];
    categoriesVues: string[];
    reponses: Record<string, string[]>;
    prets: string[];
    verdicts: Record<string, boolean>;
    refus: Record<string, string[]>;
    points: Record<string, number>;
    gains: Record<string, number>;
}

export function idDeReponse(joueur: string, rang: number): string {
    return `${joueur}:${String(rang)}`;
}

function reponsesDe(etat: EtatBac, joueur: string): string[] {
    return etat.reponses[joueur] as string[];
}

function aJuger(etat: EtatBac): { id: string; joueur: string; rang: number }[] {
    return etat.ordre.flatMap((joueur) =>
        reponsesDe(etat, joueur).flatMap((texte, rang) =>
            texte !== '' && commencePar(texte, etat.lettre)
                ? [{ id: idDeReponse(joueur, rang), joueur, rang }]
                : [],
        ),
    );
}

export function pointsDeReponse(texte: string, lettre: string): number {
    const mots = texte
        .split(/[\s-]+/)
        .filter((mot) => mot !== '' && commencePar(mot, lettre));
    return Math.max(1, mots.length);
}

export function etatDeReponse(
    etat: EtatBac,
    joueur: string,
    rang: number,
): EtatReponse {
    const texte = reponsesDe(etat, joueur)[rang] as string;
    if (texte === '') {
        return 'vide';
    }
    if (!commencePar(texte, etat.lettre)) {
        return 'hors_lettre';
    }
    if (etat.verdicts[idDeReponse(joueur, rang)] !== true) {
        return 'refusee';
    }
    const cle = cleDeMot(texte);
    const jumelles = etat.ordre.filter(
        (autre) =>
            etat.verdicts[idDeReponse(autre, rang)] === true &&
            cleDeMot(reponsesDe(etat, autre)[rang] as string) === cle,
    );
    return jumelles.length > 1 ? 'doublon' : 'valide';
}

function nouvelleManche(etat: EtatBac, alea: Alea): EtatBac {
    const lettres = LETTRES_BAC.filter(
        (lettre) => !etat.lettresVues.includes(lettre),
    );
    const lettre = lettres[alea.entier(lettres.length)] as string;
    const categories = melanger(
        LISTES.filter((liste) => !etat.categoriesVues.includes(liste)),
        alea,
    ).slice(0, etat.regles.categories as number);
    return {
        ...etat,
        phase: 'ecriture',
        manche: etat.manche + 1,
        lettre,
        lettresVues: [...etat.lettresVues, lettre],
        categories,
        categoriesVues: [...etat.categoriesVues, ...categories],
        reponses: Object.fromEntries(
            etat.ordre.map((joueur) => [joueur, categories.map(() => '')]),
        ),
        prets: [],
        verdicts: {},
        refus: {},
        gains: {},
    };
}

function conclure(etat: EtatBac, verdicts: Record<string, boolean>): EtatBac {
    const juge = { ...etat, verdicts };
    const gains = Object.fromEntries(
        etat.ordre.map((joueur) => [
            joueur,
            etat.categories.reduce(
                (total, _categorie, rang) =>
                    etatDeReponse(juge, joueur, rang) === 'valide'
                        ? total +
                          pointsDeReponse(
                              reponsesDe(juge, joueur)[rang] as string,
                              etat.lettre,
                          )
                        : total,
                0,
            ),
        ]),
    );
    return {
        ...juge,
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

function cloturer(etat: EtatBac): EtatBac {
    return aJuger(etat).length === 0
        ? conclure(etat, {})
        : { ...etat, phase: 'jugement' };
}

function depouiller(etat: EtatBac): EtatBac {
    const seuil = (etat.ordre.length - 1) / 2;
    return conclure(
        etat,
        Object.fromEntries(
            aJuger(etat).map(({ id }) => [
                id,
                Object.values(etat.refus).filter((refuses) =>
                    refuses.includes(id),
                ).length <= seuil,
            ]),
        ),
    );
}

function lireReponses(etat: EtatBac, coup: unknown): string[] | null {
    const saisies = lireChamp(coup, 'reponses');
    if (
        !Array.isArray(saisies) ||
        saisies.length !== etat.categories.length ||
        saisies.some(
            (saisie) =>
                typeof saisie !== 'string' || saisie.length > REPONSE_MAX,
        )
    ) {
        return null;
    }
    return (saisies as string[]).map((saisie) =>
        saisie.replace(/\s+/g, ' ').trim(),
    );
}

function ecrire(etat: EtatBac, joueur: string, coup: unknown): Tour<EtatBac> {
    const type = lireChamp(coup, 'type');
    if (type !== 'repondre' && type !== 'terminer') {
        return { erreur: 'coup_invalide' };
    }
    const fournies = lireChamp(coup, 'reponses') !== undefined;
    const reponses = fournies
        ? lireReponses(etat, coup)
        : reponsesDe(etat, joueur);
    if (!reponses || (type === 'repondre' && !fournies)) {
        return { erreur: 'coup_invalide' };
    }
    const ecrit = {
        ...etat,
        reponses: { ...etat.reponses, [joueur]: reponses },
    };
    if (type === 'repondre') {
        return { etat: ecrit };
    }
    const prets = [...etat.prets, joueur];
    return {
        etat:
            prets.length === etat.ordre.length
                ? cloturer({ ...ecrit, prets })
                : { ...ecrit, prets },
    };
}

function voter(etat: EtatBac, joueur: string, coup: unknown): Tour<EtatBac> {
    const refuses = lireChamp(coup, 'refus');
    if (
        lireChamp(coup, 'type') !== 'voter' ||
        !Array.isArray(refuses) ||
        refuses.some((id) => typeof id !== 'string')
    ) {
        return { erreur: 'coup_invalide' };
    }
    const permis = aJuger(etat)
        .filter((reponse) => reponse.joueur !== joueur)
        .map((reponse) => reponse.id);
    const refus = {
        ...etat.refus,
        [joueur]: permis.filter((id) => refuses.includes(id)),
    };
    const vote = { ...etat, refus };
    return {
        etat:
            Object.keys(refus).length === etat.ordre.length
                ? depouiller(vote)
                : vote,
    };
}

function jouerEnArbitre(etat: EtatBac, coup: unknown): Tour<EtatBac> {
    const type = lireChamp(coup, 'type');
    if (etat.phase === 'ecriture' && type === 'temps') {
        return { etat: cloturer(etat) };
    }
    if (etat.phase === 'vote' && type === 'depouiller') {
        return { etat: depouiller(etat) };
    }
    if (etat.phase === 'jugement' && type === 'verdicts') {
        const verdicts = lireChamp(coup, 'verdicts');
        return {
            etat:
                typeof verdicts === 'object' && verdicts !== null
                    ? conclure(etat, verdicts as Record<string, boolean>)
                    : { ...etat, phase: 'vote', refus: {} },
        };
    }
    return { erreur: 'coup_invalide' };
}

function jouer(
    etat: EtatBac,
    joueur: string,
    coup: unknown,
    alea: Alea,
): Tour<EtatBac> {
    if (etat.phase === 'fini') {
        return { erreur: 'partie_terminee' };
    }
    if (etat.phase === 'resultats') {
        if (joueur !== ARBITRE && !etat.ordre.includes(joueur)) {
            return { erreur: 'pas_ton_tour' };
        }
        if (lireChamp(coup, 'type') !== 'suite') {
            return { erreur: 'coup_invalide' };
        }
        return {
            etat:
                etat.manche === (etat.regles.manches as number)
                    ? { ...etat, phase: 'fini' }
                    : nouvelleManche(etat, alea),
        };
    }
    if (joueur === ARBITRE) {
        return jouerEnArbitre(etat, coup);
    }
    if (!attendus(etat).includes(joueur)) {
        return { erreur: 'pas_ton_tour' };
    }
    return etat.phase === 'ecriture'
        ? ecrire(etat, joueur, coup)
        : voter(etat, joueur, coup);
}

function attendus(etat: EtatBac): string[] {
    if (etat.phase === 'ecriture') {
        return etat.ordre.filter((joueur) => !etat.prets.includes(joueur));
    }
    if (etat.phase === 'vote') {
        return etat.ordre.filter((joueur) => !(joueur in etat.refus));
    }
    return etat.phase === 'resultats' ? etat.ordre : [];
}

function echeance(etat: EtatBac): Echeance | null {
    const delais = {
        ecriture: [etat.regles.duree as number, 'temps'],
        vote: [DELAI_VOTE_BAC_MS, 'depouiller'],
        resultats: [DELAI_RESULTATS_BAC_MS, 'suite'],
    } as const;
    if (etat.phase === 'jugement' || etat.phase === 'fini') {
        return null;
    }
    const [delaiMs, type] = delais[etat.phase];
    return {
        cle: `${etat.phase}-${String(etat.manche)}`,
        delaiMs,
        joueur: ARBITRE,
        coup: { type },
    };
}

function arbitrage(etat: EtatBac): DemandeArbitrage | null {
    if (etat.phase !== 'jugement') {
        return null;
    }
    return {
        cle: `manche-${String(etat.manche)}`,
        questions: aJuger(etat).map(({ id, joueur, rang }) => ({
            id,
            categorie: etat.categories[rang] as string,
            lettre: etat.lettre,
            reponse: reponsesDe(etat, joueur)[rang] as string,
        })),
    };
}

export const ptitBac = definirJeu<EtatBac>({
    id: 'ptit-bac',
    nom: 'Le P’tit Bac',
    joueursMin: 2,
    joueursMax: 8,
    options: REGLAGES,
    creer: (joueurs, alea, reglages = lireReglages(REGLAGES, null)) =>
        nouvelleManche(
            {
                regles: reglages,
                ordre: joueurs,
                phase: 'ecriture',
                manche: 0,
                lettre: '',
                lettresVues: [],
                categories: [],
                categoriesVues: [],
                reponses: {},
                prets: [],
                verdicts: {},
                refus: {},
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
    vuePublique: (etat) => {
        const cache = etat.phase === 'ecriture';
        const juge = etat.phase === 'resultats' || etat.phase === 'fini';
        return {
            phase: etat.phase,
            manche: etat.manche,
            manches: etat.regles.manches as number,
            lettre: etat.lettre,
            categories: etat.categories,
            prets: etat.prets,
            votants: Object.keys(etat.refus),
            remplies: Object.fromEntries(
                etat.ordre.map((joueur) => [
                    joueur,
                    reponsesDe(etat, joueur).filter((texte) => texte !== '')
                        .length,
                ]),
            ),
            reponses: cache
                ? null
                : Object.fromEntries(
                      etat.ordre.map((joueur) => [
                          joueur,
                          reponsesDe(etat, joueur).map((texte, rang) => ({
                              id: idDeReponse(joueur, rang),
                              texte,
                              etat: juge
                                  ? etatDeReponse(etat, joueur, rang)
                                  : null,
                              aJuger:
                                  texte !== '' &&
                                  commencePar(texte, etat.lettre),
                          })),
                      ]),
                  ),
            points: etat.points,
            gains: etat.gains,
        };
    },
    vuePrivee: (etat, joueur) => ({ reponses: etat.reponses[joueur] ?? [] }),
    coupAutomatique: (etat) => {
        if (etat.phase === 'ecriture') {
            return { type: 'terminer' };
        }
        return etat.phase === 'vote'
            ? { type: 'voter', refus: [] }
            : { type: 'suite' };
    },
    echeance,
    arbitrage,
});
