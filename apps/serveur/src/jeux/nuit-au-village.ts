import { melanger } from './cartes.ts';
import {
    ARBITRE,
    type Echeance,
    type OptionJeu,
    type Reglages,
    type Tour,
    definirJeu,
    lireChamp,
    lireReglages,
} from './jeu.ts';

export type Role = 'loup' | 'villageois' | 'voyante' | 'sorciere' | 'chasseur';
export type Cause = 'loups' | 'poison' | 'vote' | 'chasseur';
export type PhaseVillage =
    | 'roles'
    | 'voyante'
    | 'loups'
    | 'sorciere'
    | 'aube'
    | 'chasseur'
    | 'debat'
    | 'vote'
    | 'verdict'
    | 'fini';

export const DELAIS_VILLAGE: Record<Exclude<PhaseVillage, 'fini'>, number> = {
    roles: 30_000,
    voyante: 40_000,
    loups: 45_000,
    sorciere: 40_000,
    aube: 12_000,
    chasseur: 30_000,
    debat: 180_000,
    vote: 60_000,
    verdict: 12_000,
};
export const DELAI_ROLE_ABSENT_MS = 7_000;

export interface Mort {
    joueur: string;
    role: Role;
    cause: Cause;
}

export const REGLAGES: OptionJeu[] = [
    {
        id: 'rythme',
        nom: 'Temps de débat et de vote',
        choix: [
            { valeur: 50, nom: 'Court' },
            { valeur: 100, nom: 'Normal' },
            { valeur: 200, nom: 'Long' },
        ],
        defaut: 100,
    },
];

export interface EtatVillage {
    regles: Reglages;
    ordre: string[];
    roles: Record<string, Role>;
    vivants: string[];
    phase: PhaseVillage;
    nuit: number;
    prets: string[];
    votesLoups: Record<string, string>;
    victime: string | null;
    potions: { vie: boolean; mort: boolean };
    visions: { cible: string; role: Role }[];
    morts: Mort[];
    annonce: string[];
    votes: Record<string, string>;
    tireur: string | null;
    retour: 'debat' | 'nuit';
    gagnants: 'village' | 'loups' | null;
}

export function composer(nombre: number): Role[] {
    let loups = 1;
    if (nombre >= 9) {
        loups = 3;
    } else if (nombre >= 6) {
        loups = 2;
    }
    const speciaux: Role[] = [
        'voyante',
        ...(nombre >= 6 ? (['sorciere'] as const) : []),
        ...(nombre >= 7 ? (['chasseur'] as const) : []),
    ];
    return [
        ...Array.from({ length: loups }, () => 'loup' as const),
        ...speciaux,
        ...Array.from(
            { length: nombre - loups - speciaux.length },
            () => 'villageois' as const,
        ),
    ];
}

function vivant(etat: EtatVillage, role: Role): string | undefined {
    return etat.vivants.find((joueur) => etat.roles[joueur] === role);
}

function loups(etat: EtatVillage): string[] {
    return etat.vivants.filter((joueur) => etat.roles[joueur] === 'loup');
}

function plusVote(votes: Record<string, string>, ordre: string[]): string[] {
    const comptes = ordre.map(
        (joueur) =>
            Object.values(votes).filter((cible) => cible === joueur).length,
    );
    const maximum = Math.max(...comptes);
    return maximum === 0
        ? []
        : ordre.filter((_joueur, rang) => comptes[rang] === maximum);
}

function tuer(etat: EtatVillage, joueurs: string[], cause: Cause): EtatVillage {
    return {
        ...etat,
        vivants: etat.vivants.filter((joueur) => !joueurs.includes(joueur)),
        morts: [
            ...etat.morts,
            ...joueurs.map((joueur) => ({
                joueur,
                role: etat.roles[joueur] as Role,
                cause,
            })),
        ],
        annonce: joueurs,
    };
}

function commencerNuit(etat: EtatVillage): EtatVillage {
    return {
        ...etat,
        phase: 'voyante',
        nuit: etat.nuit + 1,
        prets: [],
        votesLoups: {},
        victime: null,
        votes: {},
        tireur: null,
    };
}

function poursuivre(etat: EtatVillage, retour: 'debat' | 'nuit'): EtatVillage {
    const meute = loups(etat).length;
    if (meute === 0 || meute * 2 >= etat.vivants.length) {
        return {
            ...etat,
            phase: 'fini',
            gagnants: meute === 0 ? 'village' : 'loups',
        };
    }
    return retour === 'debat'
        ? { ...etat, phase: 'debat', prets: [], votes: {}, tireur: null }
        : commencerNuit(etat);
}

function apresLAnnonce(etat: EtatVillage): EtatVillage {
    const retour = etat.phase === 'aube' ? 'debat' : 'nuit';
    const tireur = etat.annonce.find(
        (joueur) => etat.roles[joueur] === 'chasseur',
    );
    return tireur
        ? { ...etat, phase: 'chasseur', tireur, retour }
        : poursuivre(etat, retour);
}

function devorer(etat: EtatVillage): EtatVillage {
    const [victime] = plusVote(etat.votesLoups, etat.ordre);
    return { ...etat, phase: 'sorciere', victime: victime ?? null };
}

function leverLeJour(
    etat: EtatVillage,
    sauvee: boolean,
    empoisonnee: string | null,
): EtatVillage {
    const devores =
        etat.victime !== null && !sauvee && etat.victime !== empoisonnee
            ? [etat.victime]
            : [];
    const parLesLoups = tuer(etat, devores, 'loups');
    const mortsDeLaNuit = empoisonnee
        ? tuer(parLesLoups, [empoisonnee], 'poison')
        : parLesLoups;
    return {
        ...mortsDeLaNuit,
        phase: 'aube',
        annonce: [...devores, ...(empoisonnee ? [empoisonnee] : [])],
    };
}

function depouiller(etat: EtatVillage): EtatVillage {
    const designes = plusVote(etat.votes, etat.ordre);
    return {
        ...tuer(etat, designes.length === 1 ? designes : [], 'vote'),
        phase: 'verdict',
    };
}

function cibleVivante(etat: EtatVillage, coup: unknown): string | null {
    const cible = lireChamp(coup, 'cible');
    return typeof cible === 'string' && etat.vivants.includes(cible)
        ? cible
        : null;
}

function jouerEnArbitre(etat: EtatVillage, coup: unknown): Tour<EtatVillage> {
    if (lireChamp(coup, 'type') !== 'temps') {
        return { erreur: 'coup_invalide' };
    }
    const suites: Record<Exclude<PhaseVillage, 'fini'>, () => EtatVillage> = {
        roles: () => commencerNuit(etat),
        voyante: () => ({ ...etat, phase: 'loups' }),
        loups: () => devorer(etat),
        sorciere: () => leverLeJour(etat, false, null),
        aube: () => apresLAnnonce(etat),
        verdict: () => apresLAnnonce(etat),
        chasseur: () => poursuivre(etat, etat.retour),
        debat: () => ({ ...etat, phase: 'vote', votes: {} }),
        vote: () => depouiller(etat),
    };
    return { etat: suites[etat.phase as Exclude<PhaseVillage, 'fini'>]() };
}

function jouerDeNuit(
    etat: EtatVillage,
    joueur: string,
    coup: unknown,
): Tour<EtatVillage> {
    const type = lireChamp(coup, 'type');
    const cible = cibleVivante(etat, coup);
    if (etat.phase === 'voyante') {
        if (type !== 'sonder' || !cible || cible === joueur) {
            return { erreur: 'coup_invalide' };
        }
        return {
            etat: {
                ...etat,
                phase: 'loups',
                visions: [
                    ...etat.visions,
                    { cible, role: etat.roles[cible] as Role },
                ],
            },
        };
    }
    if (etat.phase === 'loups') {
        if (type !== 'devorer' || !cible || etat.roles[cible] === 'loup') {
            return { erreur: 'coup_invalide' };
        }
        const votesLoups = { ...etat.votesLoups, [joueur]: cible };
        const vote = { ...etat, votesLoups };
        return {
            etat:
                Object.keys(votesLoups).length === loups(etat).length
                    ? devorer(vote)
                    : vote,
        };
    }
    const sauver = lireChamp(coup, 'sauver') === true;
    const poison = lireChamp(coup, 'poison');
    const empoisonnee =
        typeof poison === 'string' &&
        etat.vivants.includes(poison) &&
        poison !== joueur
            ? poison
            : null;
    if (
        type !== 'potion' ||
        (sauver && (!etat.potions.vie || etat.victime === null)) ||
        (poison !== null && poison !== undefined && !empoisonnee) ||
        (empoisonnee !== null && !etat.potions.mort)
    ) {
        return { erreur: 'coup_invalide' };
    }
    return {
        etat: leverLeJour(
            {
                ...etat,
                potions: {
                    vie: etat.potions.vie && !sauver,
                    mort: etat.potions.mort && empoisonnee === null,
                },
            },
            sauver,
            empoisonnee,
        ),
    };
}

function jouerDeJour(
    etat: EtatVillage,
    joueur: string,
    coup: unknown,
): Tour<EtatVillage> {
    const type = lireChamp(coup, 'type');
    const cible = cibleVivante(etat, coup);
    if (etat.phase === 'chasseur') {
        if (type !== 'tirer' || !cible) {
            return { erreur: 'coup_invalide' };
        }
        return {
            etat: poursuivre(
                { ...tuer(etat, [cible], 'chasseur'), tireur: null },
                etat.retour,
            ),
        };
    }
    if (etat.phase === 'debat') {
        if (type !== 'pret') {
            return { erreur: 'coup_invalide' };
        }
        const prets = [...etat.prets, joueur];
        return {
            etat:
                prets.length * 2 > etat.vivants.length
                    ? { ...etat, phase: 'vote', prets, votes: {} }
                    : { ...etat, prets },
        };
    }
    if (type !== 'voter' || !cible || cible === joueur) {
        return { erreur: 'coup_invalide' };
    }
    const votes = { ...etat.votes, [joueur]: cible };
    const vote = { ...etat, votes };
    return {
        etat:
            Object.keys(votes).length === etat.vivants.length
                ? depouiller(vote)
                : vote,
    };
}

function jouer(
    etat: EtatVillage,
    joueur: string,
    coup: unknown,
): Tour<EtatVillage> {
    const type = lireChamp(coup, 'type');
    if (etat.phase === 'fini') {
        return { erreur: 'partie_terminee' };
    }
    if (joueur === ARBITRE) {
        return jouerEnArbitre(etat, coup);
    }
    if (!attendus(etat).includes(joueur)) {
        return { erreur: 'pas_ton_tour' };
    }
    if (etat.phase === 'roles') {
        if (type !== 'pret') {
            return { erreur: 'coup_invalide' };
        }
        const prets = [...etat.prets, joueur];
        return {
            etat:
                prets.length === etat.ordre.length
                    ? commencerNuit(etat)
                    : { ...etat, prets },
        };
    }
    if (etat.phase === 'aube' || etat.phase === 'verdict') {
        return type === 'suite'
            ? { etat: apresLAnnonce(etat) }
            : { erreur: 'coup_invalide' };
    }
    return ['voyante', 'loups', 'sorciere'].includes(etat.phase)
        ? jouerDeNuit(etat, joueur, coup)
        : jouerDeJour(etat, joueur, coup);
}

function attendus(etat: EtatVillage): string[] {
    const seul = (joueur: string | undefined | null) =>
        joueur ? [joueur] : [];
    const listes: Record<PhaseVillage, () => string[]> = {
        roles: () =>
            etat.ordre.filter((joueur) => !etat.prets.includes(joueur)),
        voyante: () => seul(vivant(etat, 'voyante')),
        loups: () => loups(etat).filter((loup) => !(loup in etat.votesLoups)),
        sorciere: () => seul(vivant(etat, 'sorciere')),
        aube: () => etat.ordre,
        verdict: () => etat.ordre,
        chasseur: () => seul(etat.tireur),
        debat: () =>
            etat.vivants.filter((joueur) => !etat.prets.includes(joueur)),
        vote: () => etat.vivants.filter((joueur) => !(joueur in etat.votes)),
        fini: () => [],
    };
    return listes[etat.phase]();
}

function echeance(etat: EtatVillage): Echeance | null {
    if (etat.phase === 'fini') {
        return null;
    }
    const sansActeur =
        (etat.phase === 'voyante' || etat.phase === 'sorciere') &&
        attendus(etat).length === 0;
    return {
        cle: `${etat.phase}-${String(etat.nuit)}-${String(etat.morts.length)}`,
        delaiMs: sansActeur
            ? DELAI_ROLE_ABSENT_MS
            : (DELAIS_VILLAGE[etat.phase] * (etat.regles.rythme as number)) /
              100,
        joueur: ARBITRE,
        coup: { type: 'temps' },
    };
}

function classement(etat: EtatVillage): string[] | null {
    if (etat.phase !== 'fini') {
        return null;
    }
    const gagne = (joueur: string) =>
        (etat.roles[joueur] === 'loup') === (etat.gagnants === 'loups');
    const rang = (joueur: string) =>
        (gagne(joueur) ? 0 : 2) + (etat.vivants.includes(joueur) ? 0 : 1);
    return [...etat.ordre].sort((a, b) => rang(a) - rang(b));
}

export const nuitAuVillage = definirJeu<EtatVillage>({
    id: 'nuit-au-village',
    nom: 'Nuit au Village',
    joueursMin: 5,
    joueursMax: 12,
    options: REGLAGES,
    creer: (joueurs, alea, reglages = lireReglages(REGLAGES, null)) => {
        const roles = melanger(composer(joueurs.length), alea);
        return {
            regles: reglages,
            ordre: joueurs,
            roles: Object.fromEntries(
                joueurs.map((joueur, rang) => [joueur, roles[rang] as Role]),
            ),
            vivants: joueurs,
            phase: 'roles',
            nuit: 0,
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
        };
    },
    jouer,
    attendus,
    classement,
    vuePublique: (etat) => ({
        phase: etat.phase,
        nuit: etat.nuit,
        vivants: etat.vivants,
        morts: etat.morts,
        annonce: etat.annonce,
        prets: etat.prets,
        votants: Object.keys(etat.votes),
        votes:
            etat.phase === 'verdict' || etat.phase === 'fini'
                ? etat.votes
                : null,
        tireur: etat.tireur,
        gagnants: etat.gagnants,
        composition: composer(etat.ordre.length),
        roles: etat.phase === 'fini' ? etat.roles : null,
    }),
    vuePrivee: (etat, joueur) => {
        const role = etat.roles[joueur] ?? null;
        return {
            role,
            meute:
                role === 'loup'
                    ? etat.ordre.filter((autre) => etat.roles[autre] === 'loup')
                    : [],
            votesLoups: role === 'loup' ? etat.votesLoups : {},
            visions: role === 'voyante' ? etat.visions : [],
            potions: role === 'sorciere' ? etat.potions : null,
            victime:
                role === 'sorciere' && etat.phase === 'sorciere'
                    ? etat.victime
                    : null,
        };
    },
    coupAutomatique: (etat) => {
        if (etat.phase === 'roles') {
            return { type: 'pret' };
        }
        return etat.phase === 'aube' || etat.phase === 'verdict'
            ? { type: 'suite' }
            : null;
    },
    echeance,
});
