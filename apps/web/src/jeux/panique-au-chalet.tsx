import { useEffect, useState } from 'preact/hooks';
import type { Participant, PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre } from '../ui';
import { COULEURS_JOUEURS, pseudoDe } from './commun';

interface Hypothese {
    suspect: string;
    arme: string;
    piece: string;
}

interface Entree extends Hypothese {
    joueur: string;
    par: string | null;
}

interface Destination {
    piece: string;
    arrivee: string | number;
    reste: number;
}

interface VuePublique {
    phase:
        'deplacement' | 'trajet' | 'hypothese' | 'refutation' | 'fin' | 'fini';
    tour: string;
    incarnes: Record<string, string>;
    positions: Record<string, string | number>;
    surPlace: boolean;
    de: number;
    des: number[];
    destinations: Destination[];
    passage: string | null;
    hypothese: Hypothese | null;
    refutateur: string | null;
    elimines: string[];
    journal: Entree[];
    tailles: Record<string, number>;
    solution: Hypothese | null;
    gagnant: string | null;
}

interface VuePrivee {
    main: string[];
    vues: { carte: string; par: string }[];
    aMontrer: string[];
}

const LARGEUR = 23;
const PLAN = [
    'AAAAAA..BBBBBBB..CCCCCC',
    'AAAAAA..BBBBBBB..CCCCCC',
    'AAAAAAa.BBBBBBB.cCCCCCC',
    'AAAAAA..BBBBBBB..CCCCCC',
    'AAAAAA..BBBBBBB..CCCCCC',
    '....a....b...b....c....',
    '..d........e........f..',
    'DDDDDD..EEEEEEE..FFFFFF',
    'DDDDDD..EEEEEEE..FFFFFF',
    'DDDDDDdeEEEEEEEefFFFFFF',
    'DDDDDD..EEEEEEE..FFFFFF',
    'DDDDDD..EEEEEEE..FFFFFF',
    '...........e...........',
    '....g....h...h....i....',
    'GGGGGG..HHHHHHH..IIIIII',
    'GGGGGG..HHHHHHH..IIIIII',
    'GGGGGGg.HHHHHHH.iIIIIII',
    'GGGGGG..HHHHHHH..IIIIII',
    'GGGGGG..HHHHHHH..IIIIII',
].join('');
const PORTE = /^[a-i]$/;

const NOMS: Record<string, string> = {
    A: 'Cuisine',
    B: 'Salle à manger',
    C: 'Véranda',
    D: 'Bibliothèque',
    E: 'Salon',
    F: 'Sauna',
    G: 'Atelier',
    H: 'Chambre',
    I: 'Cellier',
    s0: 'Tante Ursule',
    s1: 'Capitaine Bélanger',
    s2: 'Docteure Mirabel',
    s3: 'Cousin Octave',
    s4: 'Mamie Capucine',
    s5: 'Chef Anatole',
    a0: 'Tisonnier',
    a1: 'Piolet',
    a2: 'Hache',
    a3: 'Raquette',
    a4: 'Cafetière',
    a5: 'Lanterne',
};
const PIECES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
const SUSPECTS = ['s0', 's1', 's2', 's3', 's4', 's5'];
const ARMES = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5'];
const FONDS_PIECES = [
    'bg-[#3b4a66]',
    'bg-[#4a3b66]',
    'bg-[#3b6658]',
    'bg-[#66583b]',
    'bg-[#5a3b4a]',
    'bg-[#3b5a66]',
    'bg-[#4f663b]',
    'bg-[#663b3b]',
    'bg-[#3b3f66]',
];

const AVEC_ARTICLE: Record<string, string> = {
    A: 'la cuisine',
    B: 'la salle à manger',
    C: 'la véranda',
    D: 'la bibliothèque',
    E: 'le salon',
    F: 'le sauna',
    G: 'l’atelier',
    H: 'la chambre',
    I: 'le cellier',
    a0: 'le tisonnier',
    a1: 'le piolet',
    a2: 'la hache',
    a3: 'la raquette',
    a4: 'la cafetière',
    a5: 'la lanterne',
};

const nom = (carte: string) => NOMS[carte] ?? carte;
const avecArticle = (carte: string) => AVEC_ARTICLE[carte] ?? nom(carte);

function phrase(hypothese: Hypothese): string {
    return `${nom(hypothese.suspect)}, avec ${avecArticle(hypothese.arme)}, dans ${avecArticle(hypothese.piece)}`;
}

function recit(joueurs: Participant[], vue: VuePublique): string {
    const qui = pseudoDe(joueurs, vue.tour);
    if (vue.phase === 'fini') {
        return vue.gagnant
            ? `${pseudoDe(joueurs, vue.gagnant)} a résolu l'affaire !`
            : 'Personne n’a trouvé : le coupable court toujours.';
    }
    if (vue.phase === 'refutation') {
        return `${pseudoDe(joueurs, vue.refutateur ?? '')} choisit une carte à montrer à ${qui}`;
    }
    const recits = {
        deplacement: `À ${qui} de se déplacer`,
        trajet: `${qui} a fait ${vue.des.join(' et ')} : ${String(vue.de)} pas`,
        hypothese: `${qui} peut formuler une hypothèse`,
        fin: `${qui} termine son tour`,
    };
    return recits[vue.phase];
}

function couleurDe(suspect: string): string {
    return (
        COULEURS_JOUEURS[SUSPECTS.indexOf(suspect)] ??
        (COULEURS_JOUEURS[0] as string)
    );
}

function Plateau({ vue }: { vue: VuePublique }) {
    const pions = new Map<number, string[]>();
    const dansLesPieces: Record<string, number> = {};
    SUSPECTS.forEach((suspect) => {
        const position = vue.positions[suspect];
        let cellule = typeof position === 'number' ? position : -1;
        if (typeof position === 'string') {
            const deja = dansLesPieces[position] ?? 0;
            dansLesPieces[position] = deja + 1;
            const cases = [...PLAN]
                .map((lettre, index) => (lettre === position ? index : -1))
                .filter((index) => index >= 0);
            cellule = cases[cases.length - 1 - deja] ?? -1;
        }
        pions.set(cellule, [...(pions.get(cellule) ?? []), suspect]);
    });
    return (
        <div
            class="grid"
            style={{
                gridTemplateColumns: `repeat(${String(LARGEUR)}, 1.7rem)`,
            }}
        >
            {[...PLAN].map((lettre, cellule) => {
                const piece = PIECES.indexOf(lettre);
                const premiere = PLAN.indexOf(lettre) === cellule;
                const fond =
                    piece >= 0
                        ? (FONDS_PIECES[piece] ?? '')
                        : PORTE.test(lettre)
                          ? 'bg-[#f2e08a]/40'
                          : 'bg-[#1c2740]';
                return (
                    <span
                        key={cellule}
                        class={`relative flex h-[1.7rem] items-center justify-center ${fond} ${piece >= 0 ? '' : 'border border-[#0f1830]'}`}
                    >
                        {piece >= 0 && premiere && (
                            <span class="absolute top-1 left-1 z-10 text-base font-bold whitespace-nowrap">
                                {nom(lettre)}
                            </span>
                        )}
                        {(pions.get(cellule) ?? []).map((suspect) => (
                            <svg
                                key={suspect}
                                viewBox="0 0 4 4"
                                class="h-5 w-5"
                                role="img"
                                aria-label={nom(suspect)}
                            >
                                <circle
                                    cx="2"
                                    cy="2"
                                    r="1.6"
                                    fill={couleurDe(suspect)}
                                    stroke="#0f2240"
                                    stroke-width="0.5"
                                />
                            </svg>
                        ))}
                    </span>
                );
            })}
        </div>
    );
}

function Journal({
    joueurs,
    entrees,
}: {
    joueurs: Participant[];
    entrees: Entree[];
}) {
    return (
        <ul class="flex flex-col gap-1">
            {entrees.map((entree, rang) => (
                <li key={rang}>
                    <span class="font-bold">
                        {pseudoDe(joueurs, entree.joueur)}
                    </span>{' '}
                    : {phrase(entree)}.{' '}
                    <span class="text-ardoise">
                        {entree.par
                            ? `${pseudoDe(joueurs, entree.par)} montre une carte.`
                            : 'Personne ne réfute.'}
                    </span>
                </li>
            ))}
        </ul>
    );
}

export function EcranChalet({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-4">
            <p class="font-main text-5xl text-lien">{recit(joueurs, vue)}</p>
            <div class="flex min-h-0 flex-1 items-start gap-6">
                <Plateau vue={vue} />
                <div class="flex min-w-0 flex-1 flex-col gap-3 text-lg">
                    {vue.solution && (
                        <p class="text-2xl font-bold">
                            C'était {phrase(vue.solution)}.
                        </p>
                    )}
                    {vue.hypothese && !vue.solution && (
                        <p class="text-2xl">{phrase(vue.hypothese)} ?</p>
                    )}
                    <ul class="grid grid-cols-2 gap-x-4 gap-y-1">
                        {SUSPECTS.map((suspect) => {
                            const joueur = joueurs.find(
                                (autre) => vue.incarnes[autre.id] === suspect,
                            );
                            const elimine =
                                joueur !== undefined &&
                                vue.elimines.includes(joueur.id);
                            return (
                                <li
                                    key={suspect}
                                    class={`flex items-center gap-2 ${elimine ? 'line-through opacity-50' : ''} ${joueur && !joueur.connecte ? 'opacity-60' : ''}`}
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
                                            fill={couleurDe(suspect)}
                                        />
                                    </svg>
                                    <span>
                                        <span class="font-bold">
                                            {nom(suspect)}
                                        </span>{' '}
                                        <span class="text-ardoise">
                                            {joueur
                                                ? `: ${joueur.pseudo}`
                                                : '(personne)'}
                                        </span>
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                    <Journal
                        joueurs={joueurs}
                        entrees={vue.journal.slice(-5)}
                    />
                </div>
            </div>
        </div>
    );
}

function Choix({
    titre,
    cartes,
    choisie,
    surChoix,
}: {
    titre: string;
    cartes: string[];
    choisie: string;
    surChoix: (carte: string) => void;
}) {
    return (
        <div class="flex flex-col gap-1">
            <p class="text-sm text-ardoise">{titre}</p>
            <div class="flex flex-wrap gap-1">
                {cartes.map((carte) => (
                    <button
                        key={carte}
                        type="button"
                        aria-pressed={carte === choisie}
                        onClick={() => {
                            surChoix(carte);
                        }}
                        class={`min-h-10 rounded-lg border-2 border-encre px-2 text-sm font-semibold ${carte === choisie ? 'bg-bleu text-white' : 'bg-surface text-encre'}`}
                    >
                        {nom(carte)}
                    </button>
                ))}
            </div>
        </div>
    );
}

export function ManetteChalet({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const prive = salle.partie.privee as VuePrivee;
    const { joueurs } = salle.partie;
    const [suspect, setSuspect] = useState('');
    const [arme, setArme] = useState('');
    const [piece, setPiece] = useState('');
    const [accusation, setAccusation] = useState(false);
    const [ecartees, setEcartees] = useState<string[]>([]);
    const id = moi.id ?? '';
    const monTour = vue.tour === id && vue.phase !== 'fini';
    const { phase, tour } = vue;
    useEffect(() => {
        setSuspect('');
        setArme('');
        setPiece('');
        setAccusation(false);
    }, [phase, tour]);

    const coup = (contenu: object) => {
        envoyer({ type: 'coup', coup: contenu });
    };
    const peutAccuser =
        monTour &&
        (vue.phase === 'deplacement' ||
            vue.phase === 'hypothese' ||
            vue.phase === 'fin');
    const monSuspect = vue.incarnes[id];
    const maPosition = monSuspect ? vue.positions[monSuspect] : undefined;

    return (
        <Cadre>
            <p class="font-semibold">
                {vue.elimines.includes(id)
                    ? 'Ton accusation était fausse : tu ne joues plus, mais tu montres encore tes cartes.'
                    : `${recit(joueurs, vue)}.`}
            </p>
            {monSuspect && (
                <p class="flex items-center gap-2 text-sm">
                    <svg
                        aria-hidden="true"
                        viewBox="0 0 2 2"
                        class="h-4 w-4 shrink-0"
                    >
                        <circle
                            cx="1"
                            cy="1"
                            r="1"
                            fill={couleurDe(monSuspect)}
                            stroke="#0f2240"
                            stroke-width="0.2"
                        />
                    </svg>
                    Tu incarnes {nom(monSuspect)}.
                </p>
            )}
            {vue.solution && <p>C'était {phrase(vue.solution)}.</p>}
            {vue.hypothese && !vue.solution && (
                <p class="text-sm">{phrase(vue.hypothese)} ?</p>
            )}
            {vue.phase === 'refutation' && vue.refutateur === id && (
                <Choix
                    titre="Montre une de ces cartes"
                    cartes={prive.aMontrer}
                    choisie=""
                    surChoix={(carte) => {
                        coup({ type: 'montrer', carte });
                    }}
                />
            )}
            {monTour && vue.phase === 'deplacement' && !accusation && (
                <div class="flex flex-col gap-2">
                    <Bouton
                        surClic={() => {
                            coup({ type: 'lancer' });
                        }}
                    >
                        Lancer les dés
                    </Bouton>
                    {vue.surPlace && typeof maPosition === 'string' && (
                        <Bouton
                            variante="discret"
                            surClic={() => {
                                coup({ type: 'rester' });
                            }}
                        >
                            Faire une hypothèse sur place, dans{' '}
                            {avecArticle(maPosition)}
                        </Bouton>
                    )}
                    {vue.passage && (
                        <Bouton
                            variante="discret"
                            surClic={() => {
                                coup({ type: 'passage' });
                            }}
                        >
                            Passage secret vers {avecArticle(vue.passage)}
                        </Bouton>
                    )}
                </div>
            )}
            {monTour && vue.phase === 'trajet' && (
                <div class="flex flex-col gap-2">
                    {vue.destinations.map((destination) => (
                        <Bouton
                            key={destination.piece}
                            variante={
                                destination.reste === 0
                                    ? 'principal'
                                    : 'discret'
                            }
                            surClic={() => {
                                coup({
                                    type: 'aller',
                                    piece: destination.piece,
                                });
                            }}
                        >
                            {destination.reste === 0
                                ? `Entrer : ${nom(destination.piece)}`
                                : `Vers ${avecArticle(destination.piece)} (encore ${String(destination.reste)})`}
                        </Bouton>
                    ))}
                </div>
            )}
            {monTour && vue.phase === 'hypothese' && !accusation && (
                <div class="flex flex-col gap-2">
                    <Choix
                        titre="Qui ?"
                        cartes={SUSPECTS}
                        choisie={suspect}
                        surChoix={setSuspect}
                    />
                    <Choix
                        titre="Avec quoi ?"
                        cartes={ARMES}
                        choisie={arme}
                        surChoix={setArme}
                    />
                    <Bouton
                        desactive={!suspect || !arme}
                        surClic={() => {
                            coup({ type: 'supposer', suspect, arme });
                        }}
                    >
                        Proposer cette hypothèse
                    </Bouton>
                    <Bouton
                        variante="discret"
                        surClic={() => {
                            coup({ type: 'finir' });
                        }}
                    >
                        Ne pas faire d’hypothèse
                    </Bouton>
                </div>
            )}
            {monTour && vue.phase === 'fin' && !accusation && (
                <Bouton
                    surClic={() => {
                        coup({ type: 'finir' });
                    }}
                >
                    Finir mon tour
                </Bouton>
            )}
            {peutAccuser && !accusation && (
                <Bouton
                    variante="discret"
                    surClic={() => {
                        setAccusation(true);
                    }}
                >
                    Accuser (une erreur t'élimine)
                </Bouton>
            )}
            {peutAccuser && accusation && (
                <div class="flex flex-col gap-2">
                    <Choix
                        titre="Qui ?"
                        cartes={SUSPECTS}
                        choisie={suspect}
                        surChoix={setSuspect}
                    />
                    <Choix
                        titre="Avec quoi ?"
                        cartes={ARMES}
                        choisie={arme}
                        surChoix={setArme}
                    />
                    <Choix
                        titre="Où ?"
                        cartes={PIECES}
                        choisie={piece}
                        surChoix={setPiece}
                    />
                    <div class="flex gap-2">
                        <Bouton
                            variante="discret"
                            surClic={() => {
                                setAccusation(false);
                            }}
                        >
                            Annuler
                        </Bouton>
                        <div class="flex flex-1 flex-col">
                            <Bouton
                                desactive={!suspect || !arme || !piece}
                                surClic={() => {
                                    coup({
                                        type: 'accuser',
                                        suspect,
                                        arme,
                                        piece,
                                    });
                                }}
                            >
                                J'accuse
                            </Bouton>
                        </div>
                    </div>
                </div>
            )}
            <div class="flex flex-col gap-1">
                <p class="text-sm text-ardoise">
                    Ton carnet : touche une carte pour l'écarter.
                </p>
                <div class="flex flex-wrap gap-1">
                    {[...SUSPECTS, ...ARMES, ...PIECES].map((carte) => {
                        const vue_ = prive.vues.find(
                            (autre) => autre.carte === carte,
                        );
                        const aMoi = prive.main.includes(carte);
                        const ecartee = ecartees.includes(carte);
                        let style = 'bg-surface text-encre';
                        if (aMoi) {
                            style = 'bg-[#6ee7c5] text-[#0f2240]';
                        } else if (vue_) {
                            style = 'bg-[#f2e08a] text-[#0f2240]';
                        } else if (ecartee) {
                            style = 'bg-surface text-ardoise line-through';
                        }
                        return (
                            <button
                                key={carte}
                                type="button"
                                disabled={aMoi || vue_ !== undefined}
                                onClick={() => {
                                    setEcartees(
                                        ecartee
                                            ? ecartees.filter(
                                                  (autre) => autre !== carte,
                                              )
                                            : [...ecartees, carte],
                                    );
                                }}
                                class={`rounded-md border border-encre px-2 py-1 text-xs ${style}`}
                            >
                                {nom(carte)}
                                {aMoi && ' (à toi)'}
                                {vue_ && ` (${pseudoDe(joueurs, vue_.par)})`}
                            </button>
                        );
                    })}
                </div>
            </div>
            <div class="text-sm">
                <Journal joueurs={joueurs} entrees={vue.journal.slice(-6)} />
            </div>
        </Cadre>
    );
}
