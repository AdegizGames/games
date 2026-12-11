import type { Alea } from './jeu.ts';

export type Couleur = 'P' | 'C' | 'K' | 'T';

export interface Carte {
    id: string;
    valeur: number;
    couleur: Couleur;
}

export const COULEURS: Couleur[] = ['P', 'C', 'K', 'T'];

export function creerPaquet(): Carte[] {
    return COULEURS.flatMap((couleur) =>
        Array.from({ length: 13 }, (_, rang) => ({
            id: `${String(rang + 1)}${couleur}`,
            valeur: rang + 1,
            couleur,
        })),
    );
}

export function melanger<Element>(elements: Element[], alea: Alea): Element[] {
    const melange = [...elements];
    for (let rang = melange.length - 1; rang > 0; rang--) {
        const autre = alea.entier(rang + 1);
        const garde = melange[rang] as Element;
        melange[rang] = melange[autre] as Element;
        melange[autre] = garde;
    }
    return melange;
}

export function lireIdentifiants(valeur: unknown): string[] | null {
    if (
        !Array.isArray(valeur) ||
        valeur.some((element) => typeof element !== 'string') ||
        new Set(valeur).size !== valeur.length
    ) {
        return null;
    }
    return valeur as string[];
}
