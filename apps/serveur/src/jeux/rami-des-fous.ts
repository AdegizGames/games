import {
    COULEURS,
    type Couleur,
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

export const MAIN_RAMI = 13;
export const OUVERTURE = 51;
export const MANCHES_RAMI = 3;
export const AS_HAUT = 14;

export interface CarteRami {
    id: string;
    valeur: number;
    couleur: Couleur | null;
}

export interface Pose {
    carte: CarteRami;
    valeur: number;
    couleur: Couleur | null;
}

export interface Combinaison {
    genre: 'suite' | 'groupe';
    poses: Pose[];
}

export interface EvenementRami {
    joueur: string;
    action: 'pioche' | 'reprend' | 'etale' | 'ajoute' | 'echange' | 'jette';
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
        defaut: MANCHES_RAMI,
    },
    {
        id: 'ouverture',
        nom: 'Points pour ouvrir',
        choix: [
            { valeur: 30, nom: '30' },
            { valeur: 40, nom: '40' },
            { valeur: 51, nom: '51' },
        ],
        defaut: OUVERTURE,
    },
];

export interface EtatRami {
    regles: Reglages;
    ordre: string[];
    mains: Record<string, CarteRami[]>;
    pioche: CarteRami[];
    defausse: CarteRami[];
    table: Combinaison[];
    ouverts: string[];
    tour: string;
    phase: 'pioche' | 'jeu' | 'fini';
    manche: number;
    scores: Record<string, number>;
    dernier: EvenementRami | null;
}

export function creerPaquetRami(): CarteRami[] {
    const cartes: CarteRami[] = [];
    for (const copie of [0, 1]) {
        for (const couleur of COULEURS) {
            for (let valeur = 1; valeur <= 13; valeur++) {
                cartes.push({
                    id: `${String(valeur)}${couleur}-${String(copie)}`,
                    valeur,
                    couleur,
                });
            }
        }
        cartes.push(
            { id: `F-${String(copie)}a`, valeur: 0, couleur: null },
            { id: `F-${String(copie)}b`, valeur: 0, couleur: null },
        );
    }
    return cartes;
}

export function estFou(carte: CarteRami): boolean {
    return carte.couleur === null;
}

function pointsDeValeur(valeur: number): number {
    if (valeur === AS_HAUT) {
        return 11;
    }
    return valeur > 10 ? 10 : valeur;
}

export function pointsDeCombinaison(combinaison: Combinaison): number {
    return combinaison.poses.reduce(
        (total, pose) => total + pointsDeValeur(pose.valeur),
        0,
    );
}

export function penalite(main: CarteRami[]): number {
    return main.reduce(
        (total, carte) =>
            total +
            (estFou(carte)
                ? 20
                : pointsDeValeur(carte.valeur === 1 ? AS_HAUT : carte.valeur)),
        0,
    );
}

function arrangerGroupe(cartes: CarteRami[]): Combinaison | null {
    const naturelles = cartes.filter((carte) => !estFou(carte));
    const valeur = (naturelles[0] as CarteRami).valeur;
    const couleurs = new Set(naturelles.map((carte) => carte.couleur));
    if (
        cartes.length > 4 ||
        naturelles.some((carte) => carte.valeur !== valeur) ||
        couleurs.size !== naturelles.length
    ) {
        return null;
    }
    return {
        genre: 'groupe',
        poses: cartes.map((carte) => ({
            carte,
            valeur: valeur === 1 ? AS_HAUT : valeur,
            couleur: carte.couleur,
        })),
    };
}

function arrangerSuite(
    cartes: CarteRami[],
    asHaut: boolean,
    voulu?: number,
): Combinaison | null {
    const naturelles = cartes.filter((carte) => !estFou(carte));
    const fous = cartes.filter(estFou);
    const couleur = (naturelles[0] as CarteRami).couleur;
    const rang = (carte: CarteRami) =>
        carte.valeur === 1 && asHaut ? AS_HAUT : carte.valeur;
    const triees = [...naturelles].sort((a, b) => rang(a) - rang(b));
    const rangs = triees.map(rang);
    if (
        naturelles.some((carte) => carte.couleur !== couleur) ||
        new Set(rangs).size !== rangs.length
    ) {
        return null;
    }
    const bas = rangs[0] as number;
    const haut = rangs[rangs.length - 1] as number;
    const libres = fous.length - (haut - bas + 1 - rangs.length);
    const sommet = Math.min(AS_HAUT, haut + libres);
    const debut = voulu ?? bas - (libres - (sommet - haut));
    const fin = debut + cartes.length - 1;
    if (
        libres < 0 ||
        !Number.isInteger(debut) ||
        debut < 1 ||
        debut > bas ||
        fin < haut ||
        fin > AS_HAUT
    ) {
        return null;
    }
    const reserve = [...fous];
    const poses: Pose[] = [];
    for (let valeur = debut; valeur <= fin; valeur++) {
        const naturelle = triees.find((carte) => rang(carte) === valeur);
        poses.push({
            carte: naturelle ?? (reserve.pop() as CarteRami),
            valeur,
            couleur,
        });
    }
    return { genre: 'suite', poses };
}

export function arranger(
    cartes: CarteRami[],
    debut?: number,
): Combinaison | null {
    const naturelles = cartes.filter((carte) => !estFou(carte));
    if (cartes.length < 3 || naturelles.length < 2) {
        return null;
    }
    return (
        arrangerGroupe(cartes) ??
        arrangerSuite(cartes, false, debut) ??
        arrangerSuite(cartes, true, debut)
    );
}

export function prolonger(
    cible: Combinaison,
    ajoutees: CarteRami[],
    voulu?: number,
): Combinaison | null {
    const cartes = [...cible.poses.map((pose) => pose.carte), ...ajoutees];
    if (cible.genre === 'groupe') {
        return arrangerGroupe(cartes);
    }
    const ancien = (cible.poses[0] as Pose).valeur;
    const dernier = ancien + cible.poses.length - 1;
    for (
        let debut = ancien;
        debut >= 1 && debut + cartes.length - 1 >= dernier;
        debut--
    ) {
        const suite =
            voulu === undefined || voulu === debut
                ? (arrangerSuite(cartes, false, debut) ??
                  arrangerSuite(cartes, true, debut))
                : null;
        if (suite) {
            return suite;
        }
    }
    return null;
}

function lireDebut(valeur: unknown): number | undefined {
    return typeof valeur === 'number' ? valeur : undefined;
}

function trier(main: CarteRami[]): CarteRami[] {
    const cle = (carte: CarteRami) =>
        estFou(carte)
            ? 1000
            : COULEURS.indexOf(carte.couleur as Couleur) * 20 + carte.valeur;
    return [...main].sort(
        (a, b) => cle(a) - cle(b) || a.id.localeCompare(b.id),
    );
}

function mainDe(etat: EtatRami, joueur: string): CarteRami[] {
    return etat.mains[joueur] as CarteRami[];
}

function apres(etat: EtatRami, joueur: string): string {
    return etat.ordre[
        (etat.ordre.indexOf(joueur) + 1) % etat.ordre.length
    ] as string;
}

function debuterManche(
    base: Pick<EtatRami, 'regles' | 'ordre' | 'manche' | 'scores'>,
    alea: Alea,
): EtatRami {
    const paquet = melanger(creerPaquetRami(), alea);
    const mains = Object.fromEntries(
        base.ordre.map((joueur, rang) => [
            joueur,
            trier(paquet.slice(rang * MAIN_RAMI, (rang + 1) * MAIN_RAMI)),
        ]),
    );
    const reste = paquet.slice(base.ordre.length * MAIN_RAMI);
    return {
        ...base,
        mains,
        pioche: reste.slice(1),
        defausse: reste.slice(0, 1),
        table: [],
        ouverts: [],
        tour: base.ordre[(base.manche - 1) % base.ordre.length] as string,
        phase: 'pioche',
        dernier: null,
    };
}

function cartesChoisies(
    main: CarteRami[],
    valeur: unknown,
): CarteRami[] | null {
    const ids = lireIdentifiants(valeur);
    const cartes = ids?.map((id) => main.find((carte) => carte.id === id));
    return cartes?.every((carte) => carte !== undefined)
        ? (cartes as CarteRami[])
        : null;
}

function retirer(main: CarteRami[], cartes: CarteRami[]): CarteRami[] {
    return main.filter((carte) => !cartes.includes(carte));
}

function piocher(
    etat: EtatRami,
    joueur: string,
    coup: unknown,
    alea: Alea,
): Tour<EtatRami> {
    const source = lireChamp(coup, 'source');
    if (lireChamp(coup, 'type') !== 'piocher') {
        return { erreur: 'coup_invalide' };
    }
    if (source === 'defausse') {
        const prise = etat.defausse[etat.defausse.length - 1];
        if (!prise) {
            return { erreur: 'coup_invalide' };
        }
        return {
            etat: {
                ...etat,
                defausse: etat.defausse.slice(0, -1),
                mains: {
                    ...etat.mains,
                    [joueur]: trier([...mainDe(etat, joueur), prise]),
                },
                phase: 'jeu',
                dernier: { joueur, action: 'reprend' },
            },
        };
    }
    if (source !== 'pioche') {
        return { erreur: 'coup_invalide' };
    }
    const vide = etat.pioche.length === 0;
    const pioche = vide
        ? melanger(etat.defausse.slice(0, -1), alea)
        : etat.pioche;
    const tiree = pioche[0];
    if (!tiree) {
        return { erreur: 'pioche_vide' };
    }
    return {
        etat: {
            ...etat,
            pioche: pioche.slice(1),
            defausse: vide ? etat.defausse.slice(-1) : etat.defausse,
            mains: {
                ...etat.mains,
                [joueur]: trier([...mainDe(etat, joueur), tiree]),
            },
            phase: 'jeu',
            dernier: { joueur, action: 'pioche' },
        },
    };
}

function etaler(etat: EtatRami, joueur: string, coup: unknown): Tour<EtatRami> {
    const main = mainDe(etat, joueur);
    const demandes = lireChamp(coup, 'combinaisons');
    if (!Array.isArray(demandes) || demandes.length === 0) {
        return { erreur: 'coup_invalide' };
    }
    const groupes = demandes.map((demande) => cartesChoisies(main, demande));
    const toutes = groupes.flatMap((groupe) => groupe ?? []);
    const voulus = lireChamp(coup, 'debuts');
    const debuts: unknown[] = Array.isArray(voulus) ? voulus : [];
    const combinaisons = groupes.map(
        (groupe, rang) => groupe && arranger(groupe, lireDebut(debuts[rang])),
    );
    if (
        combinaisons.some((combinaison) => !combinaison) ||
        new Set(toutes).size !== toutes.length ||
        toutes.length >= main.length
    ) {
        return { erreur: 'coup_invalide' };
    }
    const valides = combinaisons as Combinaison[];
    const ouvert = etat.ouverts.includes(joueur);
    const points = valides.reduce(
        (total, combinaison) => total + pointsDeCombinaison(combinaison),
        0,
    );
    if (!ouvert && points < (etat.regles.ouverture as number)) {
        return { erreur: 'ouverture_insuffisante' };
    }
    return {
        etat: {
            ...etat,
            table: [...etat.table, ...valides],
            ouverts: ouvert ? etat.ouverts : [...etat.ouverts, joueur],
            mains: { ...etat.mains, [joueur]: retirer(main, toutes) },
            dernier: { joueur, action: 'etale' },
        },
    };
}

function ajouter(
    etat: EtatRami,
    joueur: string,
    coup: unknown,
): Tour<EtatRami> {
    const main = mainDe(etat, joueur);
    const rang = lireChamp(coup, 'combinaison');
    const cible = typeof rang === 'number' ? etat.table[rang] : undefined;
    const cartes = cartesChoisies(main, lireChamp(coup, 'cartes'));
    if (!etat.ouverts.includes(joueur)) {
        return { erreur: 'pas_ouvert' };
    }
    if (
        !cible ||
        !cartes ||
        cartes.length === 0 ||
        cartes.length >= main.length
    ) {
        return { erreur: 'coup_invalide' };
    }
    const nouvelle = prolonger(
        cible,
        cartes,
        lireDebut(lireChamp(coup, 'debut')),
    );
    if (!nouvelle) {
        return { erreur: 'coup_invalide' };
    }
    return {
        etat: {
            ...etat,
            table: etat.table.map((autre) =>
                autre === cible ? nouvelle : autre,
            ),
            mains: { ...etat.mains, [joueur]: retirer(main, cartes) },
            dernier: { joueur, action: 'ajoute' },
        },
    };
}

function echanger(
    etat: EtatRami,
    joueur: string,
    coup: unknown,
): Tour<EtatRami> {
    const main = mainDe(etat, joueur);
    const rang = lireChamp(coup, 'combinaison');
    const cible = typeof rang === 'number' ? etat.table[rang] : undefined;
    const carte = main.find((autre) => autre.id === lireChamp(coup, 'carte'));
    if (!etat.ouverts.includes(joueur)) {
        return { erreur: 'pas_ouvert' };
    }
    if (!cible || !carte || estFou(carte)) {
        return { erreur: 'coup_invalide' };
    }
    const prises = new Set(cible.poses.map((pose) => pose.carte.couleur));
    const pose = cible.poses.find(
        (candidate) =>
            estFou(candidate.carte) &&
            (candidate.valeur === carte.valeur ||
                (candidate.valeur === AS_HAUT && carte.valeur === 1)) &&
            (cible.genre === 'suite'
                ? candidate.couleur === carte.couleur
                : !prises.has(carte.couleur)),
    );
    if (!pose) {
        return { erreur: 'coup_invalide' };
    }
    const nouvelle: Combinaison = {
        genre: cible.genre,
        poses: cible.poses.map((autre) =>
            autre === pose
                ? { ...autre, carte, couleur: carte.couleur }
                : autre,
        ),
    };
    return {
        etat: {
            ...etat,
            table: etat.table.map((autre) =>
                autre === cible ? nouvelle : autre,
            ),
            mains: {
                ...etat.mains,
                [joueur]: trier([...retirer(main, [carte]), pose.carte]),
            },
            dernier: { joueur, action: 'echange' },
        },
    };
}

function defausser(
    etat: EtatRami,
    joueur: string,
    coup: unknown,
    alea: Alea,
): Tour<EtatRami> {
    const main = mainDe(etat, joueur);
    const carte = main.find((autre) => autre.id === lireChamp(coup, 'carte'));
    if (!carte) {
        return { erreur: 'coup_invalide' };
    }
    const reste = retirer(main, [carte]);
    const jete: EtatRami = {
        ...etat,
        mains: { ...etat.mains, [joueur]: reste },
        defausse: [...etat.defausse, carte],
        dernier: { joueur, action: 'jette' },
    };
    if (reste.length > 0) {
        return {
            etat: { ...jete, tour: apres(etat, joueur), phase: 'pioche' },
        };
    }
    const scores = Object.fromEntries(
        etat.ordre.map((autre) => [
            autre,
            (etat.scores[autre] as number) + penalite(mainDe(jete, autre)),
        ]),
    );
    if (etat.manche === (etat.regles.manches as number)) {
        return { etat: { ...jete, scores, phase: 'fini' } };
    }
    return {
        etat: {
            ...debuterManche(
                {
                    regles: etat.regles,
                    ordre: etat.ordre,
                    manche: etat.manche + 1,
                    scores,
                },
                alea,
            ),
            dernier: jete.dernier,
        },
    };
}

export const ramiDesFous = definirJeu<EtatRami>({
    id: 'rami-des-fous',
    nom: 'Rami des Fous',
    joueursMin: 2,
    joueursMax: 6,
    options: REGLAGES,

    creer: (joueurs, alea, reglages = lireReglages(REGLAGES, null)) =>
        debuterManche(
            {
                regles: reglages,
                ordre: joueurs,
                manche: 1,
                scores: Object.fromEntries(
                    joueurs.map((joueur) => [joueur, 0]),
                ),
            },
            alea,
        ),

    jouer: (etat, joueur, coup, alea) => {
        if (etat.phase === 'fini') {
            return { erreur: 'partie_terminee' };
        }
        if (etat.tour !== joueur) {
            return { erreur: 'pas_ton_tour' };
        }
        if (etat.phase === 'pioche') {
            return piocher(etat, joueur, coup, alea);
        }
        switch (lireChamp(coup, 'type')) {
            case 'etaler':
                return etaler(etat, joueur, coup);
            case 'ajouter':
                return ajouter(etat, joueur, coup);
            case 'echanger':
                return echanger(etat, joueur, coup);
            case 'defausser':
                return defausser(etat, joueur, coup, alea);
            default:
                return { erreur: 'coup_invalide' };
        }
    },

    attendus: (etat) => (etat.phase === 'fini' ? [] : [etat.tour]),

    classement: (etat) =>
        etat.phase === 'fini'
            ? [...etat.ordre].sort(
                  (a, b) =>
                      (etat.scores[a] as number) - (etat.scores[b] as number),
              )
            : null,

    vuePublique: (etat) => ({
        manche: etat.manche,
        manches: etat.regles.manches as number,
        phase: etat.phase,
        tour: etat.tour,
        table: etat.table,
        defausse: etat.defausse[etat.defausse.length - 1] ?? null,
        pioche: etat.pioche.length,
        tailles: Object.fromEntries(
            etat.ordre.map((joueur) => [joueur, mainDe(etat, joueur).length]),
        ),
        ouverts: etat.ouverts,
        scores: etat.scores,
        ouverture: etat.regles.ouverture as number,
        dernier: etat.dernier,
    }),

    vuePrivee: (etat, joueur) => ({ main: etat.mains[joueur] ?? [] }),

    coupAutomatique: (etat, joueur) => {
        if (etat.phase === 'pioche') {
            return {
                type: 'piocher',
                source:
                    etat.pioche.length + etat.defausse.length > 1
                        ? 'pioche'
                        : 'defausse',
            };
        }
        const main = mainDe(etat, joueur);
        const pire = [...main].sort((a, b) => penalite([b]) - penalite([a]))[0];
        return { type: 'defausser', carte: pire?.id };
    },
});
