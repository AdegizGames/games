import { useEffect, useState } from 'preact/hooks';
import type { Participant, PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre, Champ } from '../ui';
import { pseudoDe, useSecondes } from './commun';

interface VuePublique {
    phase: 'equipes' | 'indice' | 'reglage' | 'pari' | 'revelation' | 'fini';
    hote: string;
    equipes: Record<string, number>;
    scores: number[];
    objectif: number;
    tour: number;
    medium: string;
    spectre: [string, string];
    indice: string;
    position: number;
    pari: 'gauche' | 'droite' | null;
    cible: number | null;
    gains: number[];
}

interface VuePrivee {
    cible: number | null;
}

const NOMS_EQUIPES = ['Corail', 'Azur'];
const TEXTES_EQUIPES = ['text-[#ff9ec4]', 'text-[#9ed8ff]'];
const ZONES: [number, string][] = [
    [12, 'bg-[#f2e08a]'],
    [7, 'bg-[#ffd3a8]'],
    [2, 'bg-[#6ee7c5]'],
];

function Bande({
    vue,
    cible,
    grande,
}: {
    vue: VuePublique;
    cible: number | null;
    grande: boolean;
}) {
    const montrerCurseur = vue.phase !== 'indice' && vue.phase !== 'equipes';
    return (
        <div class="flex flex-col gap-2">
            <div
                class={`relative overflow-hidden rounded-full border-2 border-brume bg-surface ${grande ? 'h-20' : 'h-12'}`}
            >
                {cible !== null &&
                    ZONES.map(([rayon, fond]) => (
                        <span
                            key={rayon}
                            class={`absolute inset-y-0 ${fond}`}
                            style={{
                                left: `${String(Math.max(0, cible - rayon))}%`,
                                right: `${String(Math.max(0, 100 - cible - rayon))}%`,
                            }}
                        />
                    ))}
                {montrerCurseur && (
                    <span
                        class="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-[#ff5c8a]"
                        style={{ left: `${String(vue.position)}%` }}
                    />
                )}
            </div>
            <div
                class={`flex justify-between gap-4 font-bold ${grande ? 'text-3xl' : 'text-sm'}`}
            >
                <span>{vue.spectre[0]}</span>
                <span class="text-right">{vue.spectre[1]}</span>
            </div>
        </div>
    );
}

function Equipes({
    joueurs,
    vue,
    grande,
}: {
    joueurs: Participant[];
    vue: VuePublique;
    grande: boolean;
}) {
    return (
        <div class={`grid grid-cols-2 ${grande ? 'gap-8' : 'gap-3'}`}>
            {NOMS_EQUIPES.map((nom, equipe) => (
                <div key={nom} class="flex flex-col gap-1">
                    <p
                        class={`font-titre font-extrabold ${grande ? `text-3xl ${TEXTES_EQUIPES[equipe] ?? ''}` : 'text-lg'}`}
                    >
                        {nom} · {vue.scores[equipe] ?? 0}
                    </p>
                    <ul class={grande ? 'text-2xl' : 'text-sm'}>
                        {joueurs
                            .filter(
                                (joueur) => vue.equipes[joueur.id] === equipe,
                            )
                            .map((joueur) => (
                                <li
                                    key={joueur.id}
                                    class={joueur.connecte ? '' : 'opacity-60'}
                                >
                                    {joueur.pseudo}
                                    {vue.phase !== 'equipes' &&
                                        vue.medium === joueur.id &&
                                        ' (médium)'}
                                </li>
                            ))}
                    </ul>
                </div>
            ))}
        </div>
    );
}

function titre(joueurs: Participant[], vue: VuePublique): string {
    const equipe = NOMS_EQUIPES[vue.tour] ?? '';
    const autre = NOMS_EQUIPES[1 - vue.tour] ?? '';
    const titres = {
        equipes: 'Les équipes',
        indice: `${equipe} : ${pseudoDe(joueurs, vue.medium)} cherche un indice`,
        reglage: `${equipe} place le curseur`,
        pari: `${autre} : plus à gauche ou plus à droite ?`,
        revelation: `${equipe} +${String(vue.gains[vue.tour] ?? 0)} · ${autre} +${String(vue.gains[1 - vue.tour] ?? 0)}`,
        fini: 'Partie terminée',
    };
    return titres[vue.phase];
}

export function EcranEntreDeux({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    const secondes = useSecondes(salle.partie);
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-6">
            <div class="flex items-baseline justify-between gap-6">
                <p
                    class={`font-main text-5xl ${vue.phase === 'equipes' ? 'text-lien' : (TEXTES_EQUIPES[vue.tour] ?? '')}`}
                >
                    {titre(joueurs, vue)}
                </p>
                <p class="text-2xl text-ardoise">
                    Premiers à {vue.objectif}
                    {secondes !== null && ` · ${String(secondes)} s`}
                </p>
            </div>
            {vue.phase !== 'equipes' && (
                <>
                    <Bande vue={vue} cible={vue.cible} grande />
                    <p class="min-h-16 text-center font-titre text-6xl font-extrabold">
                        {vue.indice && `« ${vue.indice} »`}
                    </p>
                </>
            )}
            <div class="mt-auto">
                <Equipes joueurs={joueurs} vue={vue} grande />
            </div>
        </div>
    );
}

export function ManetteEntreDeux({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const { cible } = salle.partie.privee as VuePrivee;
    const { joueurs } = salle.partie;
    const [texte, setTexte] = useState('');
    const id = moi.id ?? '';
    const monEquipe = vue.equipes[id] ?? 0;
    const aMonEquipe = vue.tour === monEquipe;
    const medium = vue.medium === id;
    const { phase, medium: mediumDuTour } = vue;
    useEffect(() => {
        setTexte('');
    }, [phase, mediumDuTour]);

    const coup = (contenu: object) => {
        envoyer({ type: 'coup', coup: contenu });
    };

    if (vue.phase === 'equipes') {
        return (
            <Cadre>
                <p class="font-semibold">
                    Tu es dans l'équipe {NOMS_EQUIPES[monEquipe]}.
                </p>
                <Equipes joueurs={joueurs} vue={vue} grande={false} />
                {vue.hote === id ? (
                    <div class="flex gap-2">
                        <Bouton
                            variante="discret"
                            surClic={() => {
                                coup({ type: 'melanger' });
                            }}
                        >
                            Mélanger
                        </Bouton>
                        <div class="flex flex-1 flex-col">
                            <Bouton
                                surClic={() => {
                                    coup({ type: 'commencer' });
                                }}
                            >
                                Commencer
                            </Bouton>
                        </div>
                    </div>
                ) : (
                    <p class="text-sm text-ardoise">
                        {pseudoDe(joueurs, vue.hote)} lance la partie.
                    </p>
                )}
            </Cadre>
        );
    }

    let consigne = titre(joueurs, vue);
    if (vue.phase === 'indice' && medium) {
        consigne =
            'Tu es le médium : donne un indice qui situe la zone verte entre les deux extrêmes.';
    } else if (vue.phase === 'reglage' && aMonEquipe && !medium) {
        consigne = `« ${vue.indice} » : placez le curseur là où vous situez l'indice.`;
    } else if (vue.phase === 'reglage' && medium) {
        consigne = 'Chut ! Tes coéquipiers placent le curseur.';
    } else if (vue.phase === 'pari' && !aMonEquipe) {
        consigne = `« ${vue.indice} » : la cible est-elle plus à gauche ou plus à droite du curseur ?`;
    }

    return (
        <Cadre>
            <p class="text-sm text-ardoise">
                Équipe {NOMS_EQUIPES[monEquipe]} · {vue.scores[monEquipe] ?? 0}{' '}
                à {vue.scores[1 - monEquipe] ?? 0}
            </p>
            <p class="font-semibold">{consigne}</p>
            <Bande vue={vue} cible={vue.cible ?? cible} grande={false} />
            {vue.phase === 'indice' && medium && (
                <form
                    class="flex flex-col gap-2"
                    onSubmit={(evenement) => {
                        evenement.preventDefault();
                        coup({ type: 'indice', texte });
                    }}
                >
                    <Champ
                        etiquette="Ton indice"
                        nom="indice"
                        type="text"
                        valeur={texte}
                        surSaisie={setTexte}
                        autoComplete="off"
                        maxLength={60}
                    />
                    <Bouton type="submit">Donner l'indice</Bouton>
                    <Bouton
                        variante="discret"
                        surClic={() => {
                            coup({ type: 'passer' });
                        }}
                    >
                        Passer mon tour
                    </Bouton>
                </form>
            )}
            {vue.phase === 'reglage' && aMonEquipe && !medium && (
                <>
                    <input
                        type="range"
                        class="h-9 w-full"
                        aria-label="Position du curseur"
                        min={0}
                        max={100}
                        step={1}
                        value={vue.position}
                        onChange={(evenement) => {
                            coup({
                                type: 'regler',
                                position: Number(evenement.currentTarget.value),
                            });
                        }}
                    />
                    <Bouton
                        surClic={() => {
                            coup({ type: 'valider' });
                        }}
                    >
                        C'est notre réponse
                    </Bouton>
                </>
            )}
            {vue.phase === 'pari' && !aMonEquipe && (
                <div class="flex gap-2">
                    <div class="flex flex-1 flex-col">
                        <Bouton
                            surClic={() => {
                                coup({ type: 'parier', cote: 'gauche' });
                            }}
                        >
                            Plus à gauche
                        </Bouton>
                    </div>
                    <div class="flex flex-1 flex-col">
                        <Bouton
                            surClic={() => {
                                coup({ type: 'parier', cote: 'droite' });
                            }}
                        >
                            Plus à droite
                        </Bouton>
                    </div>
                </div>
            )}
            {vue.phase === 'revelation' && (
                <Bouton
                    surClic={() => {
                        coup({ type: 'suite' });
                    }}
                >
                    Continuer
                </Bouton>
            )}
        </Cadre>
    );
}
