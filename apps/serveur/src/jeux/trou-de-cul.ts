import {
    type Carte,
    creerPaquet,
    lireIdentifiants,
    melanger,
} from './cartes.ts';
import {
    type Alea,
    type Tour,
    definirJeu,
    lireChamp,
    type OptionJeu,
    type Reglages,
    lireReglages,
} from './jeu.ts';

export const MANCHES = 3;
export const FORCE_DU_DEUX = 15;

export interface Pli {
    cartes: Carte[];
    force: number;
    par: string;
}

export interface Don {
    de: string;
    vers: string;
    nombre: number;
}

export interface Evenement {
    joueur: string;
    action: 'joue' | 'passe' | 'nettoie' | 'donne';
}

export const REGLAGES: OptionJeu[] = [
    {
        id: 'manches',
        nom: 'Manches',
        choix: [
            { valeur: 1, nom: '1' },
            { valeur: 3, nom: '3' },
            { valeur: 5, nom: '5' },
        ],
        defaut: MANCHES,
    },
];

export interface EtatTrou {
    regles: Reglages;
    ordre: string[];
    mains: Record<string, Carte[]>;
    manche: number;
    phase: 'echange' | 'jeu' | 'fini';
    pli: Pli | null;
    passes: string[];
    tour: string;
    sortis: string[];
    rangs: string[];
    points: Record<string, number>;
    dons: Don[];
    dernier: Evenement | null;
}

export function force(carte: Carte): number {
    if (carte.valeur === 2) {
        return FORCE_DU_DEUX;
    }
    return carte.valeur === 1 ? 14 : carte.valeur;
}

function trier(main: Carte[]): Carte[] {
    return [...main].sort(
        (a, b) => force(a) - force(b) || a.couleur.localeCompare(b.couleur),
    );
}

function mainDe(etat: EtatTrou, joueur: string): Carte[] {
    return etat.mains[joueur] as Carte[];
}

function apres(ordre: string[], joueur: string): string[] {
    const rang = ordre.indexOf(joueur);
    return [...ordre.slice(rang + 1), ...ordre.slice(0, rang)];
}

function tributs(rangs: string[]): Don[] {
    const dernier = rangs.length - 1;
    const tribut = (de: number, vers: number, nombre: number): Don => ({
        de: rangs[de] as string,
        vers: rangs[vers] as string,
        nombre,
    });
    return rangs.length < 4
        ? [tribut(dernier, 0, 1)]
        : [tribut(dernier, 0, 2), tribut(dernier - 1, 1, 1)];
}

function debuterManche(
    base: Pick<EtatTrou, 'regles' | 'ordre' | 'manche' | 'rangs' | 'points'>,
    alea: Alea,
): EtatTrou {
    const paquet = melanger(creerPaquet(), alea);
    const mains: Record<string, Carte[]> = Object.fromEntries(
        base.ordre.map((joueur) => [joueur, [] as Carte[]]),
    );
    paquet.forEach((carte, rang) => {
        const joueur = base.ordre[rang % base.ordre.length] as string;
        (mains[joueur] as Carte[]).push(carte);
    });
    const dons: Don[] = [];
    if (base.rangs.length > 0) {
        for (const tribut of tributs(base.rangs)) {
            const donneur = trier(mains[tribut.de] as Carte[]);
            const offertes = donneur.splice(-tribut.nombre);
            mains[tribut.de] = donneur;
            mains[tribut.vers] = [
                ...(mains[tribut.vers] as Carte[]),
                ...offertes,
            ];
            dons.push({
                de: tribut.vers,
                vers: tribut.de,
                nombre: tribut.nombre,
            });
        }
    }
    for (const joueur of base.ordre) {
        mains[joueur] = trier(mains[joueur] as Carte[]);
    }
    const premier =
        base.rangs[0] ??
        (base.ordre.find((joueur) =>
            (mains[joueur] as Carte[]).some((carte) => carte.id === '3T'),
        ) as string);
    return {
        ...base,
        mains,
        phase: dons.length > 0 ? 'echange' : 'jeu',
        pli: null,
        passes: [],
        tour: premier,
        sortis: [],
        dons,
        dernier: null,
    };
}

function finirManche(etat: EtatTrou, alea: Alea): EtatTrou {
    const restant = etat.ordre.filter(
        (joueur) => mainDe(etat, joueur).length > 0,
    );
    if (restant.length > 1) {
        return etat;
    }
    const rangs = [...etat.sortis, ...restant];
    const points = Object.fromEntries(
        etat.ordre.map((joueur) => [
            joueur,
            (etat.points[joueur] as number) +
                rangs.length -
                1 -
                rangs.indexOf(joueur),
        ]),
    );
    if (etat.manche === (etat.regles.manches as number)) {
        return { ...etat, phase: 'fini', rangs, points, pli: null, passes: [] };
    }
    return {
        ...debuterManche(
            {
                regles: etat.regles,
                ordre: etat.ordre,
                manche: etat.manche + 1,
                rangs,
                points,
            },
            alea,
        ),
        dernier: etat.dernier,
    };
}

function avancer(etat: EtatTrou, joueur: string): EtatTrou {
    const pli = etat.pli as Pli;
    const actifs = (depuis: string) =>
        apres(etat.ordre, depuis).filter(
            (autre) => mainDe(etat, autre).length > 0,
        );
    const encore = actifs(joueur).filter(
        (autre) => !etat.passes.includes(autre) && autre !== pli.par,
    );
    if (encore.length > 0) {
        return { ...etat, tour: encore[0] as string };
    }
    return {
        ...etat,
        pli: null,
        passes: [],
        tour:
            mainDe(etat, pli.par).length > 0
                ? pli.par
                : (actifs(pli.par)[0] as string),
    };
}

function donner(etat: EtatTrou, joueur: string, coup: unknown): Tour<EtatTrou> {
    const don = etat.dons.find((candidat) => candidat.de === joueur);
    if (!don) {
        return { erreur: 'pas_ton_tour' };
    }
    const choisies = lireIdentifiants(lireChamp(coup, 'cartes'));
    const main = mainDe(etat, joueur);
    if (
        lireChamp(coup, 'type') !== 'donner' ||
        choisies?.length !== don.nombre ||
        !choisies.every((id) => main.some((carte) => carte.id === id))
    ) {
        return { erreur: 'coup_invalide' };
    }
    const offertes = main.filter((carte) => choisies.includes(carte.id));
    const dons = etat.dons.filter((autre) => autre !== don);
    return {
        etat: {
            ...etat,
            mains: {
                ...etat.mains,
                [joueur]: main.filter((carte) => !choisies.includes(carte.id)),
                [don.vers]: trier([...mainDe(etat, don.vers), ...offertes]),
            },
            dons,
            phase: dons.length > 0 ? 'echange' : 'jeu',
            dernier: { joueur, action: 'donne' },
        },
    };
}

function poser(
    etat: EtatTrou,
    joueur: string,
    coup: unknown,
    alea: Alea,
): Tour<EtatTrou> {
    const choisies = lireIdentifiants(lireChamp(coup, 'cartes')) ?? [];
    const main = mainDe(etat, joueur);
    const cartes = main.filter((carte) => choisies.includes(carte.id));
    const premiere = cartes[0];
    if (
        !premiere ||
        cartes.length !== choisies.length ||
        cartes.some((carte) => carte.valeur !== premiere.valeur) ||
        (etat.pli !== null &&
            (cartes.length !== etat.pli.cartes.length ||
                force(premiere) <= etat.pli.force))
    ) {
        return { erreur: 'coup_invalide' };
    }
    const reste = main.filter((carte) => !choisies.includes(carte.id));
    const nettoie = force(premiere) === FORCE_DU_DEUX;
    const pose: EtatTrou = {
        ...etat,
        mains: { ...etat.mains, [joueur]: reste },
        pli: { cartes, force: force(premiere), par: joueur },
        sortis: reste.length === 0 ? [...etat.sortis, joueur] : etat.sortis,
        dernier: { joueur, action: nettoie ? 'nettoie' : 'joue' },
    };
    const suite = nettoie
        ? avancer({ ...pose, passes: apres(pose.ordre, joueur) }, joueur)
        : avancer(pose, joueur);
    return { etat: finirManche(suite, alea) };
}

export const trouDeCul = definirJeu<EtatTrou>({
    id: 'trou-de-cul',
    nom: "Le Trou d'cul",
    joueursMin: 3,
    joueursMax: 8,
    options: REGLAGES,

    creer: (joueurs, alea, reglages = lireReglages(REGLAGES, null)) =>
        debuterManche(
            {
                regles: reglages,
                ordre: joueurs,
                manche: 1,
                rangs: joueurs.length > 1 ? melanger(joueurs, alea) : [],
                points: Object.fromEntries(
                    joueurs.map((joueur) => [joueur, 0]),
                ),
            },
            alea,
        ),

    jouer: (etat, joueur, coup, alea) => {
        if (etat.phase === 'fini') {
            return { erreur: 'partie_terminee' };
        }
        if (etat.phase === 'echange') {
            return donner(etat, joueur, coup);
        }
        if (etat.tour !== joueur) {
            return { erreur: 'pas_ton_tour' };
        }
        const type = lireChamp(coup, 'type');
        if (type === 'jouer') {
            return poser(etat, joueur, coup, alea);
        }
        if (type !== 'passer' || etat.pli === null) {
            return { erreur: 'coup_invalide' };
        }
        return {
            etat: avancer(
                {
                    ...etat,
                    passes: [...etat.passes, joueur],
                    dernier: { joueur, action: 'passe' },
                },
                joueur,
            ),
        };
    },

    attendus: (etat) => {
        if (etat.phase === 'fini') {
            return [];
        }
        return etat.phase === 'echange'
            ? etat.dons.map((don) => don.de)
            : [etat.tour];
    },

    classement: (etat) =>
        etat.phase === 'fini'
            ? [...etat.ordre].sort(
                  (a, b) =>
                      (etat.points[b] as number) - (etat.points[a] as number) ||
                      etat.rangs.indexOf(a) - etat.rangs.indexOf(b),
              )
            : null,

    vuePublique: (etat) => ({
        manche: etat.manche,
        manches: etat.regles.manches as number,
        phase: etat.phase,
        pli: etat.pli,
        passes: etat.passes,
        tour: etat.tour,
        sortis: etat.sortis,
        rangs: etat.rangs,
        points: etat.points,
        tailles: Object.fromEntries(
            etat.ordre.map((joueur) => [joueur, mainDe(etat, joueur).length]),
        ),
        dons: etat.dons,
        dernier: etat.dernier,
    }),

    vuePrivee: (etat, joueur) => ({
        main: etat.mains[joueur] ?? [],
    }),

    coupAutomatique: (etat, joueur) => {
        const main = mainDe(etat, joueur);
        const don = etat.dons.find((candidat) => candidat.de === joueur);
        if (etat.phase === 'echange') {
            return {
                type: 'donner',
                cartes: main.slice(0, don?.nombre).map((carte) => carte.id),
            };
        }
        return etat.pli === null
            ? { type: 'jouer', cartes: [main[0]?.id] }
            : { type: 'passer' };
    },
});
