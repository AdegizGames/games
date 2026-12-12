import { useEffect, useRef, useState } from 'preact/hooks';
import type { PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre } from '../ui';
import { COULEURS_JOUEURS, pseudoDe, useSecondes } from './commun';

interface Trait {
    points: number[];
    couleur: number;
    epaisseur: number;
}

interface VuePublique {
    phase: 'choix' | 'dessin' | 'bilan' | 'fini';
    tour: number;
    tours: number;
    dessinateur: string;
    indice: string;
    resteApresMs: number;
    mot: string | null;
    traits: Trait[];
    trouves: string[];
    essais: { joueur: string; mot: string }[];
    points: Record<string, number>;
    gains: Record<string, number>;
}

interface VuePrivee {
    mot: string | null;
    propositions: string[];
}

const TOILE = 1000;
const POINTS_PAR_ENVOI = 100;
const ENCRES = [
    '#0f2240',
    '#e11d48',
    '#f59e0b',
    '#16a34a',
    '#2563eb',
    '#9333ea',
    '#92400e',
    '#ffffff',
];
const NOMS_ENCRES = [
    'Marine',
    'Rouge',
    'Orange',
    'Vert',
    'Bleu',
    'Violet',
    'Brun',
    'Gomme',
];
const EPAISSEURS = [8, 18, 40];
const NOMS_EPAISSEURS = ['Fin', 'Moyen', 'Large'];

function secondesDuTour(
    secondes: number | null,
    vue: VuePublique,
): number | null {
    return secondes === null
        ? null
        : secondes + Math.round(vue.resteApresMs / 1000);
}

function Dessin({ traits }: { traits: Trait[] }) {
    return (
        <>
            {traits.map((trait, rang) => (
                <polyline
                    key={rang}
                    fill="none"
                    stroke={ENCRES[trait.couleur]}
                    stroke-width={EPAISSEURS[trait.epaisseur]}
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    points={(trait.points.length === 2
                        ? [...trait.points, ...trait.points]
                        : trait.points
                    ).join(' ')}
                />
            ))}
        </>
    );
}

export function EcranGribouillis({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    const secondes = secondesDuTour(useSecondes(salle.partie), vue);
    const qui = pseudoDe(joueurs, vue.dessinateur);
    let titre = `${qui} dessine`;
    if (vue.phase === 'choix') {
        titre = `${qui} choisit son mot`;
    } else if (vue.mot) {
        titre = `C’était : ${vue.mot}`;
    }
    return (
        <div class="flex min-h-0 flex-1 items-stretch gap-8">
            <svg
                viewBox={`0 0 ${String(TOILE)} ${String(TOILE)}`}
                class="aspect-square h-full max-h-[33rem] shrink-0 rounded-3xl bg-white"
                role="img"
                aria-label="Le dessin en cours"
            >
                <Dessin traits={vue.traits} />
            </svg>
            <div class="flex min-w-0 flex-1 flex-col gap-4">
                <p class="font-main text-5xl text-lien">{titre}</p>
                <p class="text-2xl text-ardoise">
                    Tour {vue.tour} de {vue.tours}
                    {vue.phase !== 'bilan' &&
                        secondes !== null &&
                        ` · ${String(secondes)} s`}
                </p>
                {vue.phase === 'dessin' && (
                    <p class="font-titre text-5xl font-extrabold tracking-[0.3em] break-all">
                        {vue.indice}
                    </p>
                )}
                <ul class="flex flex-col gap-2">
                    {joueurs.map((joueur, rang) => {
                        const gain = vue.gains[joueur.id];
                        let etat = '';
                        if (joueur.id === vue.dessinateur) {
                            etat = 'dessine';
                        } else if (vue.trouves.includes(joueur.id)) {
                            etat = 'a trouvé !';
                        }
                        return (
                            <li
                                key={joueur.id}
                                class={`flex items-center gap-3 rounded-2xl border-2 bg-surface px-4 py-2 ${vue.trouves.includes(joueur.id) ? 'border-lien' : 'border-brume'} ${joueur.connecte ? '' : 'opacity-60'}`}
                            >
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
                                                rang % COULEURS_JOUEURS.length
                                            ]
                                        }
                                    />
                                </svg>
                                <span class="truncate text-xl font-bold">
                                    {joueur.pseudo}
                                </span>
                                <span class="truncate text-lg text-ardoise">
                                    {etat}
                                </span>
                                <span class="ml-auto shrink-0 text-xl">
                                    {vue.points[joueur.id] ?? 0}
                                    {gain !== undefined &&
                                        gain > 0 &&
                                        ` (+${String(gain)})`}
                                </span>
                            </li>
                        );
                    })}
                </ul>
                <ul class="flex flex-wrap gap-2 text-lg text-ardoise">
                    {vue.essais.map((essai, rang) => (
                        <li
                            key={rang}
                            class="rounded-full border-2 border-brume px-3 py-1"
                        >
                            {pseudoDe(joueurs, essai.joueur)} : {essai.mot}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

function Toile({
    traits,
    envoyer,
}: {
    traits: Trait[];
    envoyer: (contenu: object) => void;
}) {
    const [couleur, setCouleur] = useState(0);
    const [epaisseur, setEpaisseur] = useState(1);
    const [enCours, setEnCours] = useState<number[]>([]);
    const [envoyes, setEnvoyes] = useState<Trait[]>([]);
    const trace = useRef<number[] | null>(null);
    const nombre = traits.length;
    const confirmes = useRef(nombre);
    useEffect(() => {
        const recus = nombre - confirmes.current;
        confirmes.current = nombre;
        setEnvoyes((precedents) => (recus > 0 ? precedents.slice(recus) : []));
    }, [nombre]);

    function position(evenement: PointerEvent): [number, number] {
        const cadre = (
            evenement.currentTarget as SVGSVGElement
        ).getBoundingClientRect();
        const borner = (valeur: number) =>
            Math.max(0, Math.min(TOILE, Math.round(valeur * TOILE)));
        return [
            borner((evenement.clientX - cadre.left) / cadre.width),
            borner((evenement.clientY - cadre.top) / cadre.height),
        ];
    }

    function expedier(points: number[]) {
        const trait = { points, couleur, epaisseur };
        setEnvoyes((precedents) => [...precedents, trait]);
        envoyer({ type: 'trait', ...trait });
    }

    function commencer(evenement: PointerEvent) {
        (evenement.currentTarget as SVGSVGElement).setPointerCapture(
            evenement.pointerId,
        );
        trace.current = position(evenement);
        setEnCours(trace.current);
    }

    function continuer(evenement: PointerEvent) {
        const points = trace.current;
        if (!points) {
            return;
        }
        const [x, y] = position(evenement);
        const dernierX = points.at(-2) as number;
        const dernierY = points.at(-1) as number;
        if (Math.abs(x - dernierX) + Math.abs(y - dernierY) < 6) {
            return;
        }
        points.push(x, y);
        let suivants = points;
        if (points.length >= POINTS_PAR_ENVOI * 2) {
            expedier(points);
            suivants = [x, y];
            trace.current = suivants;
        }
        setEnCours([...suivants]);
    }

    function finir() {
        if (trace.current) {
            expedier(trace.current);
        }
        trace.current = null;
        setEnCours([]);
    }

    const visibles = [
        ...traits,
        ...envoyes,
        ...(enCours.length > 0
            ? [{ points: enCours, couleur, epaisseur }]
            : []),
    ];
    return (
        <div class="flex flex-col gap-2">
            <svg
                viewBox={`0 0 ${String(TOILE)} ${String(TOILE)}`}
                class="aspect-square w-full max-w-[calc(100dvh-17.5rem)] touch-none self-center rounded-2xl border-2 border-encre bg-white"
                role="img"
                aria-label="Ta toile"
                onPointerDown={commencer}
                onPointerMove={continuer}
                onPointerUp={finir}
                onPointerCancel={finir}
            >
                <Dessin traits={visibles} />
            </svg>
            <div class="flex justify-between gap-1">
                {ENCRES.map((encre, rang) => (
                    <button
                        key={encre}
                        type="button"
                        aria-label={NOMS_ENCRES[rang]}
                        aria-pressed={rang === couleur}
                        onClick={() => {
                            setCouleur(rang);
                        }}
                        class={`aspect-square w-9 min-w-0 shrink rounded-full border-2 ${rang === couleur ? 'border-bleu ring-2 ring-bleu' : 'border-encre'}`}
                    >
                        <svg viewBox="0 0 2 2" aria-hidden="true">
                            <circle cx="1" cy="1" r="1" fill={encre} />
                        </svg>
                    </button>
                ))}
            </div>
            <div class="grid grid-cols-5 gap-1 [&_button]:px-0 [&_button]:text-xs">
                {NOMS_EPAISSEURS.map((nom, rang) => (
                    <Bouton
                        key={nom}
                        variante={rang === epaisseur ? 'principal' : 'discret'}
                        surClic={() => {
                            setEpaisseur(rang);
                        }}
                    >
                        {nom}
                    </Bouton>
                ))}
                <Bouton
                    variante="discret"
                    surClic={() => {
                        envoyer({ type: 'annuler' });
                    }}
                >
                    Annuler
                </Bouton>
                <Bouton
                    variante="discret"
                    surClic={() => {
                        envoyer({ type: 'effacer' });
                    }}
                >
                    Effacer
                </Bouton>
            </div>
        </div>
    );
}

export function ManetteGribouillis({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const prive = salle.partie.privee as VuePrivee;
    const { joueurs } = salle.partie;
    const secondes = secondesDuTour(useSecondes(salle.partie), vue);
    const [mot, setMot] = useState('');
    const id = moi.id ?? '';
    const jeDessine = vue.dessinateur === id;
    const qui = pseudoDe(joueurs, vue.dessinateur);
    const { tour } = vue;
    useEffect(() => {
        setMot('');
    }, [tour]);

    const coup = (contenu: object) => {
        envoyer({ type: 'coup', coup: contenu });
    };

    const entete = (
        <p class="text-sm text-ardoise">
            Tour {vue.tour} de {vue.tours} · {vue.points[id] ?? 0} point
            {(vue.points[id] ?? 0) > 1 ? 's' : ''}
            {vue.phase !== 'bilan' &&
                secondes !== null &&
                ` · ${String(secondes)} s`}
        </p>
    );

    if (vue.phase === 'choix') {
        return (
            <Cadre>
                {entete}
                {jeDessine ? (
                    <>
                        <p class="font-semibold">Choisis le mot à dessiner.</p>
                        {prive.propositions.map((proposition, rang) => (
                            <Bouton
                                key={proposition}
                                variante="discret"
                                surClic={() => {
                                    coup({ type: 'choisir', mot: rang });
                                }}
                            >
                                {proposition}
                            </Bouton>
                        ))}
                    </>
                ) : (
                    <p class="font-semibold">{qui} choisit son mot.</p>
                )}
            </Cadre>
        );
    }

    if (vue.phase === 'bilan') {
        return (
            <Cadre>
                {entete}
                <p class="font-semibold">
                    C’était : {vue.mot}. Tu gagnes {vue.gains[id] ?? 0} point
                    {(vue.gains[id] ?? 0) > 1 ? 's' : ''}.
                </p>
                <Bouton
                    surClic={() => {
                        coup({ type: 'suite' });
                    }}
                >
                    {vue.tour === vue.tours
                        ? 'Voir le classement'
                        : 'Tour suivant'}
                </Bouton>
            </Cadre>
        );
    }

    if (jeDessine) {
        return (
            <Cadre>
                {entete}
                <p class="font-semibold">
                    Dessine : {prive.mot}{' '}
                    <span class="text-sm font-normal text-ardoise">
                        · {vue.trouves.length} trouvé
                        {vue.trouves.length > 1 ? 's' : ''}
                    </span>
                </p>
                <Toile traits={vue.traits} envoyer={coup} />
            </Cadre>
        );
    }

    const trouve = vue.trouves.includes(id);
    return (
        <Cadre>
            {entete}
            <p class="font-semibold">
                {trouve
                    ? 'Trouvé ! On attend les autres.'
                    : `${qui} dessine : regarde le téléviseur.`}
            </p>
            <p class="font-titre text-2xl font-extrabold tracking-[0.3em] break-all">
                {vue.indice}
            </p>
            {!trouve && (
                <form
                    class="flex gap-2"
                    onSubmit={(evenement) => {
                        evenement.preventDefault();
                        coup({ type: 'deviner', mot });
                        setMot('');
                    }}
                >
                    <input
                        class="min-w-0 flex-1 rounded-lg border-2 border-encre bg-surface px-3 py-2 text-base text-encre focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bleu"
                        name="mot"
                        type="text"
                        aria-label="Ta réponse"
                        placeholder="Ta réponse…"
                        value={mot}
                        autoComplete="off"
                        required
                        maxLength={40}
                        onInput={(evenement) => {
                            setMot(evenement.currentTarget.value);
                        }}
                    />
                    <Bouton type="submit">Deviner</Bouton>
                </form>
            )}
            <ul class="flex flex-col gap-1 text-sm text-ardoise">
                {vue.essais.slice(-5).map((essai, rang) => (
                    <li key={rang} class="truncate">
                        {pseudoDe(joueurs, essai.joueur)} : {essai.mot}
                    </li>
                ))}
            </ul>
        </Cadre>
    );
}
