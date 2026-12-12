import { melanger } from './cartes.ts';
import {
    ARBITRE,
    type Alea,
    type Echeance,
    type Tour,
    definirJeu,
    lireChamp,
    type OptionJeu,
    type Reglages,
    lireReglages,
} from './jeu.ts';
import { SPECTRES } from './spectres.ts';

export const POINTS_POUR_GAGNER = 10;
export const CADRAN = 100;
export const INDICE_ENTRE_DEUX_MAX = 60;
export const DELAI_INDICE_ED_MS = 120_000;
export const DELAI_REGLAGE_MS = 120_000;
export const DELAI_PARI_MS = 30_000;
export const DELAI_REVELATION_ED_MS = 15_000;

export type Cote = 'gauche' | 'droite';

export const REGLAGES: OptionJeu[] = [
    {
        id: 'points',
        nom: 'Points pour gagner',
        choix: [
            { valeur: 7, nom: '7' },
            { valeur: 10, nom: '10' },
            { valeur: 15, nom: '15' },
        ],
        defaut: POINTS_POUR_GAGNER,
    },
    {
        id: 'reglage',
        nom: 'Temps pour le curseur',
        choix: [
            { valeur: 60000, nom: '1 min' },
            { valeur: 120000, nom: '2 min' },
            { valeur: 180000, nom: '3 min' },
        ],
        defaut: DELAI_REGLAGE_MS,
    },
];

export interface EtatEntreDeux {
    regles: Reglages;
    ordre: string[];
    phase: 'equipes' | 'indice' | 'reglage' | 'pari' | 'revelation' | 'fini';
    equipes: Record<string, number>;
    scores: number[];
    tour: number;
    manche: number;
    mediums: number[];
    medium: string;
    spectre: [string, string];
    dejaVus: string[];
    cible: number;
    indice: string;
    position: number;
    pari: Cote | null;
    gains: number[];
}

export function pointsDeLEcart(ecart: number): number {
    if (ecart <= 2) {
        return 4;
    }
    if (ecart <= 7) {
        return 3;
    }
    return ecart <= 12 ? 2 : 0;
}

function repartir(ordre: string[], alea: Alea): Record<string, number> {
    return Object.fromEntries(
        melanger(ordre, alea).map((joueur, rang) => [joueur, rang % 2]),
    );
}

function membres(etat: EtatEntreDeux, equipe: number): string[] {
    return etat.ordre.filter((joueur) => etat.equipes[joueur] === equipe);
}

function equipiers(etat: EtatEntreDeux): string[] {
    return membres(etat, etat.tour).filter((joueur) => joueur !== etat.medium);
}

function nouvelleManche(
    etat: EtatEntreDeux,
    equipe: number,
    alea: Alea,
): EtatEntreDeux {
    const equipage = membres(etat, equipe);
    const rang = etat.mediums[equipe] as number;
    const neufs = SPECTRES.filter(([gauche]) => !etat.dejaVus.includes(gauche));
    const reserve = neufs.length > 0 ? neufs : SPECTRES;
    const spectre = reserve[alea.entier(reserve.length)] as [string, string];
    return {
        ...etat,
        phase: 'indice',
        tour: equipe,
        manche: etat.manche + 1,
        mediums: etat.mediums.map((autre, lequel) =>
            lequel === equipe ? autre + 1 : autre,
        ),
        medium: equipage[rang % equipage.length] as string,
        spectre,
        dejaVus:
            reserve === neufs ? [...etat.dejaVus, spectre[0]] : [spectre[0]],
        cible: alea.entier(CADRAN + 1),
        indice: '',
        position: CADRAN / 2,
        pari: null,
        gains: [0, 0],
    };
}

function reveler(etat: EtatEntreDeux): EtatEntreDeux {
    const points = pointsDeLEcart(Math.abs(etat.position - etat.cible));
    const bonCote: Cote | null =
        etat.cible === etat.position
            ? null
            : etat.cible < etat.position
              ? 'gauche'
              : 'droite';
    const gains = [0, 0];
    gains[etat.tour] = points;
    gains[1 - etat.tour] = points < 4 && etat.pari === bonCote ? 1 : 0;
    return {
        ...etat,
        phase: 'revelation',
        gains,
        scores: etat.scores.map(
            (score, equipe) => score + (gains[equipe] as number),
        ),
    };
}

function continuer(etat: EtatEntreDeux, alea: Alea): EtatEntreDeux {
    const meneuse = [0, 1].find(
        (equipe) =>
            (etat.scores[equipe] as number) >= (etat.regles.points as number) &&
            (etat.scores[equipe] as number) >
                (etat.scores[1 - equipe] as number),
    );
    if (meneuse !== undefined) {
        return { ...etat, phase: 'fini' };
    }
    const rattrapage =
        etat.gains[etat.tour] === 4 &&
        (etat.scores[etat.tour] as number) <
            (etat.scores[1 - etat.tour] as number);
    return nouvelleManche(etat, rattrapage ? etat.tour : 1 - etat.tour, alea);
}

function jouerEnArbitre(
    etat: EtatEntreDeux,
    coup: unknown,
    alea: Alea,
): Tour<EtatEntreDeux> {
    if (lireChamp(coup, 'type') !== 'temps') {
        return { erreur: 'coup_invalide' };
    }
    if (etat.phase === 'indice') {
        return { etat: nouvelleManche(etat, 1 - etat.tour, alea) };
    }
    if (etat.phase === 'reglage') {
        return { etat: { ...etat, phase: 'pari' } };
    }
    return {
        etat: etat.phase === 'pari' ? reveler(etat) : continuer(etat, alea),
    };
}

function jouer(
    etat: EtatEntreDeux,
    joueur: string,
    coup: unknown,
    alea: Alea,
): Tour<EtatEntreDeux> {
    const type = lireChamp(coup, 'type');
    if (etat.phase === 'fini') {
        return { erreur: 'partie_terminee' };
    }
    if (etat.phase === 'equipes') {
        if (joueur !== etat.ordre[0]) {
            return { erreur: 'reserve_a_l_hote' };
        }
        if (type === 'melanger') {
            return {
                etat: { ...etat, equipes: repartir(etat.ordre, alea) },
            };
        }
        return type === 'commencer'
            ? { etat: nouvelleManche(etat, alea.entier(2), alea) }
            : { erreur: 'coup_invalide' };
    }
    if (joueur === ARBITRE) {
        return jouerEnArbitre(etat, coup, alea);
    }
    if (!attendus(etat).includes(joueur)) {
        return { erreur: 'pas_ton_tour' };
    }
    if (etat.phase === 'revelation') {
        return type === 'suite'
            ? { etat: continuer(etat, alea) }
            : { erreur: 'coup_invalide' };
    }
    if (etat.phase === 'indice') {
        const saisie = lireChamp(coup, 'texte');
        const texte =
            typeof saisie === 'string'
                ? saisie.replace(/\s+/g, ' ').trim()
                : '';
        if (type === 'passer') {
            return { etat: nouvelleManche(etat, 1 - etat.tour, alea) };
        }
        if (
            type !== 'indice' ||
            texte === '' ||
            texte.length > INDICE_ENTRE_DEUX_MAX
        ) {
            return { erreur: 'coup_invalide' };
        }
        return { etat: { ...etat, phase: 'reglage', indice: texte } };
    }
    if (etat.phase === 'reglage') {
        const position = lireChamp(coup, 'position');
        if (type === 'valider') {
            return { etat: { ...etat, phase: 'pari' } };
        }
        if (
            type !== 'regler' ||
            !Number.isInteger(position) ||
            (position as number) < 0 ||
            (position as number) > CADRAN
        ) {
            return { erreur: 'coup_invalide' };
        }
        return { etat: { ...etat, position: position as number } };
    }
    const cote = lireChamp(coup, 'cote');
    if (type !== 'parier' || (cote !== 'gauche' && cote !== 'droite')) {
        return { erreur: 'coup_invalide' };
    }
    return { etat: reveler({ ...etat, pari: cote }) };
}

function attendus(etat: EtatEntreDeux): string[] {
    if (etat.phase === 'equipes') {
        return [etat.ordre[0] as string];
    }
    if (etat.phase === 'indice') {
        return [etat.medium];
    }
    if (etat.phase === 'reglage') {
        return equipiers(etat);
    }
    if (etat.phase === 'pari') {
        return membres(etat, 1 - etat.tour);
    }
    return etat.phase === 'revelation' ? etat.ordre : [];
}

function echeance(etat: EtatEntreDeux): Echeance | null {
    const delais = {
        indice: DELAI_INDICE_ED_MS,
        reglage: etat.regles.reglage as number,
        pari: DELAI_PARI_MS,
        revelation: DELAI_REVELATION_ED_MS,
    };
    if (etat.phase === 'equipes' || etat.phase === 'fini') {
        return null;
    }
    return {
        cle: `${etat.phase}-${String(etat.manche)}`,
        delaiMs: delais[etat.phase],
        joueur: ARBITRE,
        coup: { type: 'temps' },
    };
}

export const entreDeux = definirJeu<EtatEntreDeux>({
    id: 'entre-deux',
    nom: 'Entre Deux',
    joueursMin: 4,
    joueursMax: 12,
    options: REGLAGES,
    creer: (joueurs, alea, reglages = lireReglages(REGLAGES, null)) => ({
        regles: reglages,
        ordre: joueurs,
        phase: 'equipes',
        equipes: repartir(joueurs, alea),
        scores: [0, 1],
        tour: 0,
        manche: 0,
        mediums: [0, 0],
        medium: '',
        spectre: ['', ''],
        dejaVus: [],
        cible: 0,
        indice: '',
        position: CADRAN / 2,
        pari: null,
        gains: [0, 0],
    }),
    jouer,
    attendus,
    classement: (etat) => {
        if (etat.phase !== 'fini') {
            return null;
        }
        const gagnante =
            (etat.scores[0] as number) > (etat.scores[1] as number) ? 0 : 1;
        return [...membres(etat, gagnante), ...membres(etat, 1 - gagnante)];
    },
    vuePublique: (etat) => {
        const revele = etat.phase === 'revelation' || etat.phase === 'fini';
        return {
            phase: etat.phase,
            hote: etat.ordre[0],
            equipes: etat.equipes,
            scores: etat.scores,
            objectif: etat.regles.points as number,
            tour: etat.tour,
            medium: etat.medium,
            spectre: etat.spectre,
            indice: etat.indice,
            position: etat.position,
            pari: etat.pari,
            cible: revele ? etat.cible : null,
            gains: etat.gains,
        };
    },
    vuePrivee: (etat, joueur) => ({
        cible:
            joueur === etat.medium && etat.phase !== 'equipes'
                ? etat.cible
                : null,
    }),
    coupAutomatique: (etat) => {
        if (etat.phase === 'equipes') {
            return { type: 'commencer' };
        }
        if (etat.phase === 'indice') {
            return { type: 'passer' };
        }
        return etat.phase === 'revelation' ? { type: 'suite' } : null;
    },
    echeance,
});
