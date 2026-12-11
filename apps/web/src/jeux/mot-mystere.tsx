import { useEffect, useState } from 'preact/hooks';
import type { PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre, Champ } from '../ui';
import { COULEURS_JOUEURS, pseudoDe, useSecondes } from './commun';

type Indice = 'place' | 'present' | 'absent';

interface Essai {
    mot: string;
    indices: Indice[];
}

interface VuePublique {
    phase: 'options' | 'devine' | 'revelation' | 'fini';
    hote: string;
    longueur: number;
    longueurs: number[];
    manches: number;
    choixManches: number[];
    manche: number;
    essaisMax: number;
    grilles: Record<string, Indice[][]>;
    trouves: string[];
    finis: string[];
    points: Record<string, number>;
    gains: Record<string, number>;
    secret: string | null;
}

interface VuePrivee {
    essais: Essai[];
}

const FONDS: Record<Indice, string> = {
    place: 'bg-[#6ee7c5] text-[#0f2240]',
    present: 'bg-[#f2e08a] text-[#0f2240]',
    absent: 'bg-[#3b4a66] text-white',
};

const CASES = {
    mini: 'h-5 w-5 rounded-sm',
    moyenne: 'h-7 w-7 rounded-md',
    pleine: 'h-11 w-11 rounded-lg text-xl font-extrabold',
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const FORCE: Record<Indice, number> = { absent: 1, present: 2, place: 3 };

function Grille({
    lignes,
    longueur,
    essaisMax,
    taille,
}: {
    lignes: { indices: Indice[]; mot?: string }[];
    longueur: number;
    essaisMax: number;
    taille: keyof typeof CASES;
}) {
    const serre = taille !== 'pleine';
    return (
        <div class={`flex flex-col ${serre ? 'gap-1' : 'gap-2'}`}>
            {Array.from({ length: essaisMax }, (_, rang) => (
                <div key={rang} class={`flex ${serre ? 'gap-1' : 'gap-2'}`}>
                    {Array.from({ length: longueur }, (_vide, colonne) => {
                        const indice = lignes[rang]?.indices[colonne];
                        return (
                            <span
                                key={colonne}
                                class={`flex items-center justify-center font-titre ${CASES[taille]} ${indice ? FONDS[indice] : 'border-2 border-brume'}`}
                            >
                                {lignes[rang]?.mot?.[colonne] ?? ''}
                            </span>
                        );
                    })}
                </div>
            ))}
        </div>
    );
}

export function EcranMot({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    const secondes = useSecondes(salle.partie);
    let titre = `${pseudoDe(joueurs, vue.hote)} règle la partie`;
    if (vue.phase === 'devine') {
        titre = `Un mot de ${String(vue.longueur)} lettres`;
    } else if (vue.phase !== 'options') {
        titre = `Le mot était ${vue.secret ?? ''}`;
    }
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-5">
            <div class="flex items-baseline justify-between gap-6">
                <p class="font-main text-5xl text-lien">{titre}</p>
                <p class="text-2xl text-ardoise">
                    {vue.phase === 'options'
                        ? `${String(vue.longueur)} lettres · ${String(vue.manches)} manches`
                        : `Manche ${String(vue.manche)} de ${String(vue.manches)}`}
                    {vue.phase === 'devine' &&
                        secondes !== null &&
                        ` · ${String(secondes)} s`}
                </p>
            </div>
            <ul
                class="grid flex-1 content-center gap-4"
                style={{
                    gridTemplateColumns: `repeat(${String(Math.min(joueurs.length, 4))}, minmax(0, 1fr))`,
                }}
            >
                {joueurs.map((joueur, rang) => {
                    const gain = vue.gains[joueur.id];
                    let etat = '';
                    if (vue.trouves.includes(joueur.id)) {
                        etat = 'trouvé !';
                    } else if (vue.finis.includes(joueur.id)) {
                        etat = 'pas trouvé';
                    }
                    return (
                        <li
                            key={joueur.id}
                            class={`flex flex-col items-center gap-3 rounded-2xl border-2 bg-surface p-4 ${vue.trouves.includes(joueur.id) ? 'border-lien' : 'border-brume'} ${joueur.connecte ? '' : 'opacity-60'}`}
                        >
                            <Grille
                                lignes={(vue.grilles[joueur.id] ?? []).map(
                                    (indices) => ({ indices }),
                                )}
                                longueur={vue.longueur}
                                essaisMax={vue.essaisMax}
                                taille={joueurs.length > 4 ? 'mini' : 'moyenne'}
                            />
                            <div class="flex min-w-0 flex-col items-center gap-1">
                                <span class="flex items-center gap-2">
                                    <svg
                                        aria-hidden="true"
                                        viewBox="0 0 2 2"
                                        class="h-4 w-4 shrink-0"
                                    >
                                        <circle
                                            cx="1"
                                            cy="1"
                                            r="1"
                                            fill={
                                                COULEURS_JOUEURS[
                                                    rang %
                                                        COULEURS_JOUEURS.length
                                                ]
                                            }
                                        />
                                    </svg>
                                    <span class="truncate text-2xl font-bold">
                                        {joueur.pseudo}
                                    </span>
                                </span>
                                <span class="text-xl">
                                    {vue.points[joueur.id] ?? 0} point
                                    {(vue.points[joueur.id] ?? 0) > 1
                                        ? 's'
                                        : ''}
                                    {gain !== undefined &&
                                        gain > 0 &&
                                        ` (+${String(gain)})`}
                                </span>
                                <span class="min-h-7 text-lg text-ardoise">
                                    {etat}
                                </span>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

export function ManetteMot({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const { essais } = salle.partie.privee as VuePrivee;
    const { joueurs } = salle.partie;
    const secondes = useSecondes(salle.partie);
    const [mot, setMot] = useState('');
    const id = moi.id ?? '';
    const fini = vue.finis.includes(id);
    const nombre = essais.length;
    useEffect(() => {
        setMot('');
    }, [nombre, vue.manche]);

    const coup = (contenu: object) => {
        envoyer({ type: 'coup', coup: contenu });
    };

    const connues = new Map<string, Indice>();
    for (const essai of essais) {
        [...essai.mot].forEach((lettre, rang) => {
            const indice = essai.indices[rang] ?? 'absent';
            const connu = connues.get(lettre);
            if (!connu || FORCE[indice] > FORCE[connu]) {
                connues.set(lettre, indice);
            }
        });
    }

    if (vue.phase === 'options') {
        return (
            <Cadre>
                {vue.hote === id ? (
                    <>
                        <p class="font-semibold">Règle la partie.</p>
                        <p class="text-sm">Longueur du mot</p>
                        <div class="flex gap-2">
                            {vue.longueurs.map((longueur) => (
                                <Bouton
                                    key={longueur}
                                    variante={
                                        longueur === vue.longueur
                                            ? 'principal'
                                            : 'discret'
                                    }
                                    surClic={() => {
                                        coup({
                                            type: 'regler',
                                            longueur,
                                            manches: vue.manches,
                                        });
                                    }}
                                >
                                    {longueur} lettres
                                </Bouton>
                            ))}
                        </div>
                        <p class="text-sm">Nombre de manches</p>
                        <div class="flex gap-2">
                            {vue.choixManches.map((manches) => (
                                <Bouton
                                    key={manches}
                                    variante={
                                        manches === vue.manches
                                            ? 'principal'
                                            : 'discret'
                                    }
                                    surClic={() => {
                                        coup({
                                            type: 'regler',
                                            longueur: vue.longueur,
                                            manches,
                                        });
                                    }}
                                >
                                    {manches}
                                </Bouton>
                            ))}
                        </div>
                        <Bouton
                            surClic={() => {
                                coup({ type: 'commencer' });
                            }}
                        >
                            Commencer
                        </Bouton>
                    </>
                ) : (
                    <p class="font-semibold">
                        {pseudoDe(joueurs, vue.hote)} règle la partie :{' '}
                        {vue.longueur} lettres, {vue.manches} manches.
                    </p>
                )}
            </Cadre>
        );
    }

    return (
        <Cadre>
            <p class="text-sm text-ardoise">
                Manche {vue.manche} de {vue.manches} · {vue.points[id] ?? 0}{' '}
                point{(vue.points[id] ?? 0) > 1 ? 's' : ''}
                {vue.phase === 'devine' &&
                    secondes !== null &&
                    ` · ${String(secondes)} s`}
            </p>
            {vue.secret && (
                <p class="font-semibold">
                    Le mot était {vue.secret}.{' '}
                    {(vue.gains[id] ?? 0) > 0
                        ? `Tu gagnes ${String(vue.gains[id])} points.`
                        : 'Pas de point cette fois.'}
                </p>
            )}
            <div class="flex justify-center">
                <Grille
                    lignes={essais}
                    longueur={vue.longueur}
                    essaisMax={vue.essaisMax}
                    taille="pleine"
                />
            </div>
            {vue.phase === 'devine' && !fini && (
                <>
                    <form
                        class="flex flex-col gap-2"
                        onSubmit={(evenement) => {
                            evenement.preventDefault();
                            coup({ type: 'essayer', mot });
                        }}
                    >
                        <Champ
                            etiquette={`Ton mot de ${String(vue.longueur)} lettres`}
                            nom="mot"
                            type="text"
                            valeur={mot}
                            surSaisie={setMot}
                            autoComplete="off"
                            minLength={vue.longueur}
                            maxLength={vue.longueur + 2}
                        />
                        <Bouton type="submit">Essayer</Bouton>
                    </form>
                    <div class="flex flex-wrap justify-center gap-1">
                        {ALPHABET.map((lettre) => {
                            const indice = connues.get(lettre);
                            return (
                                <span
                                    key={lettre}
                                    class={`flex h-7 w-7 items-center justify-center rounded font-titre text-sm font-bold ${indice ? FONDS[indice] : 'border border-brume'}`}
                                >
                                    {lettre}
                                </span>
                            );
                        })}
                    </div>
                    <Bouton
                        variante="discret"
                        surClic={() => {
                            coup({ type: 'abandonner' });
                        }}
                    >
                        Abandonner ce mot
                    </Bouton>
                </>
            )}
            {vue.phase === 'devine' && fini && (
                <p class="font-semibold">
                    {vue.trouves.includes(id)
                        ? 'Trouvé ! On attend les autres.'
                        : 'On attend les autres.'}
                </p>
            )}
            {vue.phase === 'revelation' && (
                <Bouton
                    surClic={() => {
                        coup({ type: 'suite' });
                    }}
                >
                    {vue.manche === vue.manches
                        ? 'Voir le classement'
                        : 'Manche suivante'}
                </Bouton>
            )}
        </Cadre>
    );
}
