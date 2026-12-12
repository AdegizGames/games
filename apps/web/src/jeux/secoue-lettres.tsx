import { useEffect, useState } from 'preact/hooks';
import type { PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre, Champ } from '../ui';
import { COULEURS_JOUEURS, useSecondes } from './commun';

interface MotJuge {
    mot: string;
    points: number;
}

interface VuePublique {
    phase: 'recherche' | 'resultats' | 'fini';
    manche: number;
    manches: number;
    grille: string[];
    prets: string[];
    nombres: Record<string, number>;
    points: Record<string, number>;
    gains: Record<string, number>;
    mots: Record<string, MotJuge[]> | null;
}

interface VuePrivee {
    mots: string[];
}

function Grille({ lettres, grande }: { lettres: string[]; grande: boolean }) {
    const large = lettres.length > 16;
    const taille = grande
        ? large
            ? 'h-20 w-20 rounded-2xl text-5xl'
            : 'h-24 w-24 rounded-2xl text-6xl'
        : large
          ? 'h-12 w-12 rounded-xl text-2xl'
          : 'h-14 w-14 rounded-xl text-3xl';
    return (
        <div
            class={`grid ${large ? 'grid-cols-5' : 'grid-cols-4'} ${grande ? 'gap-3' : 'gap-2'}`}
        >
            {lettres.map((lettre, rang) => (
                <span
                    key={rang}
                    class={`flex items-center justify-center border-2 border-[#0f2240] bg-white font-titre font-extrabold text-[#0f2240] ${taille}`}
                >
                    {lettre}
                </span>
            ))}
        </div>
    );
}

function ListeDeMots({ mots }: { mots: MotJuge[] }) {
    if (mots.length === 0) {
        return <span class="text-ardoise">aucun mot</span>;
    }
    return (
        <span class="flex flex-wrap gap-x-3 gap-y-1">
            {mots.map(({ mot, points }) => (
                <span
                    key={mot}
                    class={points === 0 ? 'text-ardoise line-through' : ''}
                >
                    {mot}
                    {points > 0 && ` ${String(points)}`}
                </span>
            ))}
        </span>
    );
}

export function EcranSecoue({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    const secondes = useSecondes(salle.partie);
    const enRecherche = vue.phase === 'recherche';
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-5">
            <div class="flex items-baseline justify-between gap-6">
                <p class="font-main text-5xl text-lien">
                    {enRecherche
                        ? 'Trouvez le plus de mots possible'
                        : 'Les mots trouvés'}
                </p>
                <p class="text-2xl text-ardoise">
                    Manche {vue.manche} de {vue.manches}
                    {enRecherche &&
                        secondes !== null &&
                        ` · ${String(secondes)} s`}
                </p>
            </div>
            <div class="flex min-h-0 flex-1 items-center gap-10">
                <div class="shrink-0">
                    <Grille lettres={vue.grille} grande />
                </div>
                <ul class="flex min-w-0 flex-1 flex-col gap-3">
                    {joueurs.map((joueur, rang) => {
                        const gain = vue.gains[joueur.id];
                        const nombre = vue.nombres[joueur.id] ?? 0;
                        return (
                            <li
                                key={joueur.id}
                                class={`flex flex-col gap-1 rounded-2xl border-2 border-brume bg-surface px-4 py-2 ${joueur.connecte ? '' : 'opacity-60'}`}
                            >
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
                                    <span class="ml-auto shrink-0 text-xl">
                                        {vue.points[joueur.id] ?? 0} point
                                        {(vue.points[joueur.id] ?? 0) > 1
                                            ? 's'
                                            : ''}
                                        {gain !== undefined &&
                                            ` (+${String(gain)})`}
                                    </span>
                                </span>
                                <span class="text-lg">
                                    {vue.mots ? (
                                        <ListeDeMots
                                            mots={vue.mots[joueur.id] ?? []}
                                        />
                                    ) : (
                                        <span class="text-ardoise">
                                            {nombre} mot{nombre > 1 ? 's' : ''}
                                            {vue.prets.includes(joueur.id) &&
                                                ' · a fini'}
                                        </span>
                                    )}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}

export function ManetteSecoue({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const { mots } = salle.partie.privee as VuePrivee;
    const secondes = useSecondes(salle.partie);
    const [mot, setMot] = useState('');
    const id = moi.id ?? '';
    const pret = vue.prets.includes(id);
    const nombre = mots.length;
    useEffect(() => {
        setMot('');
    }, [nombre, vue.manche]);

    const coup = (contenu: object) => {
        envoyer({ type: 'coup', coup: contenu });
    };

    return (
        <Cadre>
            <p class="text-sm text-ardoise">
                Manche {vue.manche} de {vue.manches} · {vue.points[id] ?? 0}{' '}
                point{(vue.points[id] ?? 0) > 1 ? 's' : ''}
                {vue.phase === 'recherche' &&
                    secondes !== null &&
                    ` · ${String(secondes)} s`}
            </p>
            <div class="flex justify-center">
                <Grille lettres={vue.grille} grande={false} />
            </div>
            {vue.phase === 'recherche' && !pret && (
                <>
                    <form
                        class="flex flex-col gap-2"
                        onSubmit={(evenement) => {
                            evenement.preventDefault();
                            coup({ type: 'proposer', mot });
                        }}
                    >
                        <Champ
                            etiquette="Un mot de 3 lettres ou plus, lettres voisines"
                            nom="mot"
                            type="text"
                            valeur={mot}
                            surSaisie={setMot}
                            autoComplete="off"
                            maxLength={18}
                        />
                        <Bouton type="submit">Proposer</Bouton>
                    </form>
                    <Bouton
                        variante="discret"
                        surClic={() => {
                            coup({ type: 'terminer' });
                        }}
                    >
                        J'ai fini
                    </Bouton>
                </>
            )}
            {vue.phase === 'recherche' && pret && (
                <p class="font-semibold">On attend les autres.</p>
            )}
            {vue.mots ? (
                <p class="text-lg">
                    <ListeDeMots mots={vue.mots[id] ?? []} />
                </p>
            ) : (
                <p class="flex flex-wrap gap-x-3 gap-y-1 text-lg">
                    {mots.map((trouve) => (
                        <span key={trouve}>{trouve}</span>
                    ))}
                </p>
            )}
            {vue.phase === 'resultats' && (
                <>
                    <p class="font-semibold">
                        Tu gagnes {vue.gains[id] ?? 0} point
                        {(vue.gains[id] ?? 0) > 1 ? 's' : ''}. Les mots barrés
                        ont été trouvés par plusieurs joueurs.
                    </p>
                    <Bouton
                        surClic={() => {
                            coup({ type: 'suite' });
                        }}
                    >
                        {vue.manche === vue.manches
                            ? 'Voir le classement'
                            : 'Manche suivante'}
                    </Bouton>
                </>
            )}
        </Cadre>
    );
}
