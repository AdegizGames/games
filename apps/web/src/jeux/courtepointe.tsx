import { useEffect, useState } from 'preact/hooks';
import type { Participant, PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre } from '../ui';
import { COULEURS_JOUEURS, pseudoDe } from './commun';

type Terrain = 'champ' | 'foret' | 'lac' | 'pre' | 'marais' | 'mine';

interface Carre {
    terrain: Terrain;
    couronnes: number;
}

interface Reserve {
    domino: number;
    joueur: string | null;
}

type Domaine = Record<string, Carre>;

interface VuePublique {
    phase: 'ouverture' | 'pose' | 'choix' | 'fini';
    tour: string | null;
    domaines: Record<string, Domaine>;
    scores: Record<string, number>;
    pioche: number;
    aPoser: Reserve[];
    ligne: Reserve[];
    rang: number;
    dominoAPoser: { numero: number; carres: [Carre, Carre] } | null;
    dominos: Record<string, [Carre, Carre]>;
    dernier: { joueur: string; action: string } | null;
}

const COTE = 5;
const PAS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
] as const;

const FONDS: Record<Terrain, string> = {
    champ: 'bg-[#f2e08a] text-[#0f2240]',
    foret: 'bg-[#2f7d4f] text-white',
    lac: 'bg-[#4aa3df] text-white',
    pre: 'bg-[#a7d86d] text-[#0f2240]',
    marais: 'bg-[#b9a48c] text-[#0f2240]',
    mine: 'bg-[#5b5b6b] text-white',
};

const NOMS: Record<Terrain, string> = {
    champ: 'champ',
    foret: 'forêt',
    lac: 'lac',
    pre: 'pré',
    marais: 'marais',
    mine: 'mine',
};

function CarreVue({ carre, taille }: { carre: Carre; taille: string }) {
    return (
        <span
            class={`flex items-center justify-center font-bold ${taille} ${FONDS[carre.terrain]}`}
            title={NOMS[carre.terrain]}
        >
            {'♛'.repeat(carre.couronnes)}
        </span>
    );
}

function DominoVue({
    carres,
    taille,
}: {
    carres: [Carre, Carre];
    taille: string;
}) {
    return (
        <span class="flex overflow-hidden rounded-md border-2 border-[#0f2240]">
            <CarreVue carre={carres[0]} taille={taille} />
            <CarreVue carre={carres[1]} taille={taille} />
        </span>
    );
}

function bornes(domaine: Domaine) {
    const points = ['0,0', ...Object.keys(domaine)].map((position) =>
        position.split(',').map(Number),
    );
    const xs = points.map((point) => point[0] ?? 0);
    const ys = points.map((point) => point[1] ?? 0);
    return {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
    };
}

function DomaineVue({
    domaine,
    fantome,
    taille,
    surCase,
}: {
    domaine: Domaine;
    fantome?: Record<string, Carre>;
    taille: string;
    surCase?: (x: number, y: number) => void;
}) {
    const { minX, maxX, minY, maxY } = bornes(domaine);
    const large = surCase !== undefined;
    const departX = large
        ? maxX - (COTE - 1)
        : minX - Math.floor((COTE - 1 - (maxX - minX)) / 2);
    const departY = large
        ? maxY - (COTE - 1)
        : minY - Math.floor((COTE - 1 - (maxY - minY)) / 2);
    const colonnes = large ? minX + (COTE - 1) - departX + 1 : COTE;
    const rangees = large ? minY + (COTE - 1) - departY + 1 : COTE;
    return (
        <div
            class="grid gap-px"
            style={{
                gridTemplateColumns: `repeat(${String(colonnes)}, max-content)`,
            }}
        >
            {Array.from({ length: colonnes * rangees }, (_, rang) => {
                const x = departX + (rang % colonnes);
                const y = departY + Math.floor(rang / colonnes);
                const position = `${String(x)},${String(y)}`;
                const carre = domaine[position];
                const prevu = fantome?.[position];
                if (x === 0 && y === 0) {
                    return (
                        <span
                            key={position}
                            class={`flex items-center justify-center bg-white font-bold text-[#0f2240] ${taille}`}
                        >
                            ♜
                        </span>
                    );
                }
                if (carre) {
                    return (
                        <CarreVue
                            key={position}
                            carre={carre}
                            taille={taille}
                        />
                    );
                }
                if (prevu) {
                    return (
                        <span
                            key={position}
                            class="opacity-70 outline-2 outline-[#ff5c8a]"
                        >
                            <CarreVue carre={prevu} taille={taille} />
                        </span>
                    );
                }
                if (!surCase) {
                    return (
                        <span
                            key={position}
                            class={`border border-brume ${taille}`}
                        />
                    );
                }
                return (
                    <button
                        key={position}
                        type="button"
                        aria-label={`Case ${position}`}
                        class={`border border-brume bg-surface ${taille}`}
                        onClick={() => {
                            surCase(x, y);
                        }}
                    />
                );
            })}
        </div>
    );
}

function consigne(joueurs: Participant[], vue: VuePublique): string {
    if (!vue.tour) {
        return 'Les domaines sont terminés';
    }
    const qui = pseudoDe(joueurs, vue.tour);
    return vue.phase === 'pose'
        ? `${qui} pose son domino`
        : `${qui} choisit un domino`;
}

function Ligne({
    titre,
    reserves,
    vue,
    joueurs,
    taille,
    surChoix,
}: {
    titre: string;
    reserves: Reserve[];
    vue: VuePublique;
    joueurs: Participant[];
    taille: string;
    surChoix?: (domino: number) => void;
}) {
    if (reserves.length === 0) {
        return null;
    }
    return (
        <div class="flex flex-col gap-1">
            <p class="text-sm text-ardoise">{titre}</p>
            <ul class="flex flex-col gap-1">
                {reserves.map((reserve) => {
                    const carres = vue.dominos[String(reserve.domino)];
                    const contenu = (
                        <>
                            {carres && (
                                <DominoVue carres={carres} taille={taille} />
                            )}
                            <span class="truncate text-sm">
                                {reserve.joueur
                                    ? pseudoDe(joueurs, reserve.joueur)
                                    : 'libre'}
                            </span>
                        </>
                    );
                    return (
                        <li key={reserve.domino}>
                            {surChoix && !reserve.joueur ? (
                                <button
                                    type="button"
                                    class="flex w-full items-center gap-3 rounded-lg border-2 border-encre bg-surface p-1"
                                    onClick={() => {
                                        surChoix(reserve.domino);
                                    }}
                                >
                                    {contenu}
                                </button>
                            ) : (
                                <span class="flex items-center gap-3 p-1">
                                    {contenu}
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

export function EcranCourtepointe({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-4">
            <div class="flex items-baseline justify-between gap-6">
                <p class="font-main text-5xl text-lien">
                    {consigne(joueurs, vue)}
                </p>
                <p class="text-2xl text-ardoise">
                    {vue.pioche} dominos dans la pioche
                </p>
            </div>
            <div class="flex min-h-0 flex-1 items-start gap-8">
                <ul class="grid flex-1 grid-cols-2 gap-4">
                    {joueurs.map((joueur, rang) => (
                        <li
                            key={joueur.id}
                            class={`flex items-center gap-4 rounded-2xl border-2 bg-surface p-3 ${vue.tour === joueur.id ? 'border-lien' : 'border-brume'} ${joueur.connecte ? '' : 'opacity-60'}`}
                        >
                            <DomaineVue
                                domaine={vue.domaines[joueur.id] ?? {}}
                                taille={
                                    joueurs.length > 2
                                        ? 'h-10 w-10 text-sm'
                                        : 'h-12 w-12 text-base'
                                }
                            />
                            <div class="flex min-w-0 flex-col">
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
                                <span class="text-2xl">
                                    {vue.scores[joueur.id] ?? 0} point
                                    {(vue.scores[joueur.id] ?? 0) > 1
                                        ? 's'
                                        : ''}
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
                <div class="flex w-64 shrink-0 flex-col gap-4 text-xl">
                    <Ligne
                        titre="À poser"
                        reserves={vue.aPoser}
                        vue={vue}
                        joueurs={joueurs}
                        taille="h-9 w-9 text-sm"
                    />
                    <Ligne
                        titre="À choisir"
                        reserves={vue.ligne}
                        vue={vue}
                        joueurs={joueurs}
                        taille="h-9 w-9 text-sm"
                    />
                </div>
            </div>
        </div>
    );
}

export function ManetteCourtepointe({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    const [ancre, setAncre] = useState<[number, number] | null>(null);
    const [sens, setSens] = useState(0);
    const id = moi.id ?? '';
    const monTour = vue.tour === id;
    const { phase, rang } = vue;
    useEffect(() => {
        setAncre(null);
        setSens(0);
    }, [phase, rang]);

    const coup = (contenu: object) => {
        envoyer({ type: 'coup', coup: contenu });
    };

    const aPoser = monTour && vue.phase === 'pose' ? vue.dominoAPoser : null;
    const fantome: Record<string, Carre> = {};
    if (aPoser && ancre) {
        const [dx, dy] = PAS[sens] ?? PAS[0];
        fantome[`${String(ancre[0])},${String(ancre[1])}`] = aPoser.carres[0];
        fantome[`${String(ancre[0] + dx)},${String(ancre[1] + dy)}`] =
            aPoser.carres[1];
    }
    let texte = `${consigne(joueurs, vue)}.`;
    if (aPoser) {
        texte =
            'À toi : touche une case pour y mettre le premier carré de ton domino, tourne-le, puis pose.';
    } else if (monTour) {
        texte = 'À toi : choisis ton prochain domino.';
    }

    return (
        <Cadre>
            <p class="text-sm text-ardoise">
                {vue.scores[id] ?? 0} point
                {(vue.scores[id] ?? 0) > 1 ? 's' : ''} · {vue.pioche} dominos
                dans la pioche
            </p>
            <p class="font-semibold">{texte}</p>
            {aPoser && (
                <div class="flex items-center gap-3">
                    <DominoVue carres={aPoser.carres} taille="h-10 w-10" />
                    <span class="text-sm">
                        {NOMS[aPoser.carres[0].terrain]} et{' '}
                        {NOMS[aPoser.carres[1].terrain]}
                    </span>
                </div>
            )}
            <div class="flex justify-center overflow-x-auto">
                <DomaineVue
                    domaine={vue.domaines[id] ?? {}}
                    fantome={fantome}
                    taille="h-8 w-8 text-xs"
                    {...(aPoser
                        ? {
                              surCase: (x: number, y: number) => {
                                  setAncre([x, y]);
                              },
                          }
                        : {})}
                />
            </div>
            {aPoser && (
                <div class="flex flex-wrap gap-2">
                    <Bouton
                        variante="discret"
                        surClic={() => {
                            setSens((sens + 1) % PAS.length);
                        }}
                    >
                        Tourner
                    </Bouton>
                    <div class="flex flex-1 flex-col">
                        <Bouton
                            desactive={ancre === null}
                            surClic={() => {
                                if (ancre) {
                                    coup({
                                        type: 'poser',
                                        x: ancre[0],
                                        y: ancre[1],
                                        sens,
                                    });
                                }
                            }}
                        >
                            Poser
                        </Bouton>
                    </div>
                    <Bouton
                        variante="discret"
                        surClic={() => {
                            coup({ type: 'defausser' });
                        }}
                    >
                        Impossible
                    </Bouton>
                </div>
            )}
            <Ligne
                titre="À poser"
                reserves={vue.aPoser}
                vue={vue}
                joueurs={joueurs}
                taille="h-8 w-8 text-xs"
            />
            <Ligne
                titre="À choisir"
                reserves={vue.ligne}
                vue={vue}
                joueurs={joueurs}
                taille="h-8 w-8 text-xs"
                {...(monTour && vue.phase !== 'pose'
                    ? {
                          surChoix: (domino: number) => {
                              coup({ type: 'choisir', domino });
                          },
                      }
                    : {})}
            />
        </Cadre>
    );
}
