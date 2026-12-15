import { randomInt } from 'node:crypto';
import type { Question } from '../arbitre.ts';

export const ARBITRE = 'arbitre';

export interface Alea {
    entier: (maxExclu: number) => number;
}

export const ALEA_REEL: Alea = { entier: (maxExclu) => randomInt(maxExclu) };

export type Tour<Etat> = { etat: Etat } | { erreur: string };

export interface Echeance {
    cle: string;
    delaiMs: number;
    joueur: string;
    coup: unknown;
}

export interface DemandeArbitrage {
    cle: string;
    questions: Question[];
    severe?: boolean;
}

export interface Choix {
    valeur: number;
    nom: string;
}

export interface OptionJeu {
    id: string;
    nom: string;
    choix: Choix[];
    defaut: number;
}

export type Reglages = Record<string, number>;

export interface DefinitionJeu<Etat> {
    id: string;
    nom: string;
    joueursMin: number;
    joueursMax: number;
    options?: OptionJeu[];
    creer: (joueurs: string[], alea: Alea, reglages?: Reglages) => Etat;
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
    echeance?: (etat: Etat) => Echeance | null;
    arbitrage?: (etat: Etat) => DemandeArbitrage | null;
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

export function lireReglages(
    options: OptionJeu[] | undefined,
    brutes: unknown,
): Reglages {
    return Object.fromEntries(
        (options ?? []).map((option) => {
            const voulue = lireChamp(brutes, option.id);
            return [
                option.id,
                option.choix.some((choix) => choix.valeur === voulue)
                    ? (voulue as number)
                    : option.defaut,
            ];
        }),
    );
}
