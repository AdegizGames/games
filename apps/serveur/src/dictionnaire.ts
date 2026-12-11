import { readFileSync } from 'node:fs';

function lire(nom: string): string[] {
    return readFileSync(new URL(`../donnees/${nom}`, import.meta.url), 'utf8')
        .trim()
        .split('\n');
}

const MOTS = new Set(lire('mots.txt'));
const MOTS_COURANTS = lire('mots-courants.txt');

export function normaliserMot(saisie: string): string {
    return saisie
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replaceAll('œ', 'oe')
        .replaceAll('Œ', 'OE')
        .replaceAll('æ', 'ae')
        .replaceAll('Æ', 'AE')
        .trim()
        .toUpperCase();
}

export function estUnMot(mot: string): boolean {
    return MOTS.has(mot);
}

export function motsCourants(longueur: number): string[] {
    return MOTS_COURANTS.filter((mot) => mot.length === longueur);
}
