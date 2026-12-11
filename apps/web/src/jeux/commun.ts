import type { Participant } from '../temps-reel';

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
