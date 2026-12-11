import { readFileSync, writeFileSync } from 'node:fs';
import { argv, stdout } from 'node:process';

const [, , source, dossier] = argv;
if (!source || !dossier) {
    throw new Error(
        'Usage : node outils/dictionnaire.mjs <Lexique383.tsv> <dossier>',
    );
}

const CATEGORIES_COURANTES = new Set(['NOM', 'ADJ', 'VER', 'ADV']);
const FREQUENCE_COURANTE = 4;

function normaliser(mot) {
    return mot
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replaceAll('œ', 'oe')
        .replaceAll('æ', 'ae')
        .toUpperCase();
}

const [entete, ...lignes] = readFileSync(source, 'utf8').trim().split('\n');
const colonnes = entete.split('\t');
const rang = (nom) => {
    const position = colonnes.indexOf(nom);
    if (position < 0) {
        throw new Error(`Colonne absente de la source : ${nom}`);
    }
    return position;
};
const [ortho, cgram, films, livres, lemme] = [
    'ortho',
    'cgram',
    'freqlemfilms2',
    'freqlemlivres',
    'islem',
].map(rang);

const mots = new Set();
const courants = new Set();
for (const ligne of lignes) {
    const champs = ligne.split('\t');
    const mot = normaliser(champs[ortho]);
    if (!/^[A-Z]{2,15}$/.test(mot)) {
        continue;
    }
    mots.add(mot);
    const frequence = (Number(champs[films]) + Number(champs[livres])) / 2;
    if (
        champs[lemme] === '1' &&
        CATEGORIES_COURANTES.has(champs[cgram]) &&
        frequence >= FREQUENCE_COURANTE &&
        mot.length >= 4 &&
        mot.length <= 8
    ) {
        courants.add(mot);
    }
}

const ecrire = (nom, ensemble) => {
    writeFileSync(`${dossier}/${nom}`, `${[...ensemble].sort().join('\n')}\n`);
    stdout.write(`${nom} : ${String(ensemble.size)} mots\n`);
};
ecrire('mots.txt', mots);
ecrire('mots-courants.txt', courants);
