import { randomInt } from 'node:crypto';

export interface Alea {
    entier: (maxExclu: number) => number;
}

export const ALEA_REEL: Alea = { entier: (maxExclu) => randomInt(maxExclu) };

export type Tour<Etat> = { etat: Etat } | { erreur: string };

export interface DefinitionJeu<Etat> {
    id: string;
    nom: string;
    joueursMin: number;
    joueursMax: number;
    creer: (joueurs: string[], alea: Alea) => Etat;
    jouer: (
        etat: Etat,
        joueurId: string,
        coup: unknown,
        alea: Alea,
    ) => Tour<Etat>;
    attendus: (etat: Etat) => string[];
    classement: (etat: Etat) => string[] | null;
    vuePublique: (etat: Etat) => unknown;
    vuePrivee: (etat: Etat, joueurId: string) => unknown;
    coupAutomatique?: (etat: Etat, joueurId: string) => unknown;
}

export type Jeu = DefinitionJeu<unknown>;

export function definirJeu<Etat>(definition: DefinitionJeu<Etat>): Jeu {
    return definition as Jeu;
}

export function lireChamp(coup: unknown, champ: string): unknown {
    return typeof coup === 'object' && coup !== null
        ? (coup as Record<string, unknown>)[champ]
        : undefined;
}
