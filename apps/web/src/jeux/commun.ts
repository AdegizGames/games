import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Participant, PartieVue } from '../temps-reel';

export const COULEURS_JOUEURS = [
    '#9ed8ff',
    '#6ee7c5',
    '#c4b5fd',
    '#ffd3a8',
    '#ff9ec4',
    '#f2e08a',
];

export function pseudoDe(joueurs: Participant[], id: string): string {
    return joueurs.find((joueur) => joueur.id === id)?.pseudo ?? 'un joueur';
}

export function useSecondes(partie: PartieVue): number | null {
    const fin = useMemo(
        () => (partie.resteMs === null ? null : Date.now() + partie.resteMs),
        [partie],
    );
    const [, rafraichir] = useState(0);
    useEffect(() => {
        if (fin === null) {
            return undefined;
        }
        const minuterie = setInterval(() => {
            rafraichir((compte) => compte + 1);
        }, 250);
        return () => {
            clearInterval(minuterie);
        };
    }, [fin]);
    return fin === null
        ? null
        : Math.max(0, Math.ceil((fin - Date.now()) / 1000));
}

const POINTAGES: [string, string][] = [
    ['points', 'pts'],
    ['scores', 'pts'],
    ['jetons', 'jetons'],
    ['argent', '$'],
];

export function pointagesDe(
    publique: unknown,
    joueurs: Participant[],
): { valeurs: Record<string, number>; unite: string } | null {
    if (typeof publique !== 'object' || publique === null) {
        return null;
    }
    for (const [champ, unite] of POINTAGES) {
        const valeurs = (publique as Record<string, unknown>)[champ];
        if (
            typeof valeurs === 'object' &&
            valeurs !== null &&
            joueurs.every(
                (joueur) =>
                    typeof (valeurs as Record<string, unknown>)[joueur.id] ===
                    'number',
            )
        ) {
            return { valeurs: valeurs as Record<string, number>, unite };
        }
    }
    return null;
}
