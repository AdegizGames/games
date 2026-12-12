import { useEffect, useState } from 'preact/hooks';
import type { Participant, PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre } from '../ui';
import { type Carte, CarteVue } from './cartes';
import { COULEURS_JOUEURS, pseudoDe } from './commun';

interface Combinaison {
    genre: 'suite' | 'groupe';
    poses: { carte: Carte; valeur: number }[];
}

interface Preparee {
    cartes: string[];
    debut: number | null;
}

interface Lecture {
    debut: number;
    fous: number[];
}

const AS_HAUT = 14;

function lectures(cartes: Carte[], ancienne?: Combinaison): Lecture[] {
    const naturelles = cartes.filter((carte) => carte.couleur !== null);
    const couleurs = new Set(naturelles.map((carte) => carte.couleur));
    if (
        cartes.length < 3 ||
        naturelles.length < 2 ||
        naturelles.length === cartes.length ||
        couleurs.size !== 1
    ) {
        return [];
    }
    const anciennes = ancienne?.poses ?? [];
    const plancher = anciennes[0]?.valeur ?? AS_HAUT;
    const plafond = anciennes[anciennes.length - 1]?.valeur ?? 1;
    const connues = anciennes
        .filter((pose) => pose.carte.couleur === null)
        .map((pose) => pose.valeur);
    const trouvees: Lecture[] = [];
    for (let debut = 1; debut <= plancher; debut++) {
        const fin = debut + cartes.length - 1;
        for (const asHaut of [false, true]) {
            const rangs = naturelles.map((carte) =>
                carte.valeur === 1 && asHaut ? AS_HAUT : carte.valeur,
            );
            if (
                fin <= AS_HAUT &&
                fin >= plafond &&
                new Set(rangs).size === rangs.length &&
                rangs.every((rang) => rang >= debut && rang <= fin) &&
                trouvees.every((lecture) => lecture.debut !== debut)
            ) {
                const fous: number[] = [];
                for (let valeur = debut; valeur <= fin; valeur++) {
                    if (!rangs.includes(valeur) && !connues.includes(valeur)) {
                        fous.push(valeur);
                    }
                }
                trouvees.push({ debut, fous });
            }
        }
    }
    return trouvees.length > 1 ? trouvees : [];
}

const NOMS_RANGS: Record<number, string> = {
    1: 'l’as',
    11: 'le valet',
    12: 'la dame',
    13: 'le roi',
    14: 'l’as',
};

function nomDeRang(valeur: number): string {
    return NOMS_RANGS[valeur] ?? String(valeur);
}

function nomDeLecture(lecture: Lecture): string {
    const noms = lecture.fous.map(nomDeRang);
    const dernier = noms.pop() ?? '';
    return noms.length === 0
        ? `Le fou vaut ${dernier}`
        : `Les fous valent ${noms.join(', ')} et ${dernier}`;
}

interface VuePublique {
    manche: number;
    manches: number;
    phase: 'pioche' | 'jeu' | 'fini';
    tour: string;
    table: Combinaison[];
    defausse: Carte | null;
    pioche: number;
    tailles: Record<string, number>;
    ouverts: string[];
    scores: Record<string, number>;
    ouverture: number;
    dernier: { joueur: string; action: string } | null;
}

interface VuePrivee {
    main: Carte[];
}

const ACTIONS: Record<string, string> = {
    pioche: 'pioche une carte',
    reprend: 'reprend la carte de la défausse',
    etale: 'étale ses cartes',
    ajoute: 'complète une combinaison',
    echange: 'reprend un fou',
    jette: 'jette une carte',
};

function recit(joueurs: Participant[], vue: VuePublique): string {
    if (!vue.dernier) {
        return 'La manche commence.';
    }
    return `${pseudoDe(joueurs, vue.dernier.joueur)} ${ACTIONS[vue.dernier.action] ?? 'joue'}.`;
}

export function EcranRami({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    const posees = vue.table.reduce(
        (somme, combinaison) => somme + combinaison.poses.length,
        0,
    );
    const taille = posees > 36 ? 'petite' : 'moyenne';
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-5">
            <div class="flex items-baseline justify-between gap-6">
                <p class="font-main text-5xl text-lien">
                    {pseudoDe(joueurs, vue.tour)}{' '}
                    {vue.phase === 'pioche' ? 'doit piocher' : 'joue'}
                </p>
                <p class="text-2xl text-ardoise">
                    Manche {vue.manche} de {vue.manches} · pioche : {vue.pioche}
                </p>
            </div>
            <div class="flex min-h-0 flex-1 gap-8">
                <div class="flex min-w-0 flex-1 flex-wrap content-start gap-x-8 gap-y-4 overflow-hidden">
                    {vue.table.length === 0 ? (
                        <p class="text-3xl text-ardoise">
                            Personne n'a encore ouvert. Il faut {vue.ouverture}{' '}
                            points pour étaler ses premières combinaisons.
                        </p>
                    ) : (
                        vue.table.map((combinaison, rang) => (
                            <div key={rang} class="flex">
                                {combinaison.poses.map((pose) => (
                                    <span key={pose.carte.id} class="-mr-3">
                                        <CarteVue
                                            carte={pose.carte}
                                            taille={taille}
                                        />
                                    </span>
                                ))}
                            </div>
                        ))
                    )}
                </div>
                <div class="flex w-56 shrink-0 flex-col items-center gap-3">
                    <p class="text-xl text-ardoise">Défausse</p>
                    {vue.defausse ? (
                        <CarteVue carte={vue.defausse} taille="grande" />
                    ) : (
                        <p class="text-xl text-ardoise">vide</p>
                    )}
                    <p class="text-center text-2xl">{recit(joueurs, vue)}</p>
                </div>
            </div>
            <ul
                class="grid gap-4"
                style={{
                    gridTemplateColumns: `repeat(${String(joueurs.length)}, minmax(0, 1fr))`,
                }}
            >
                {joueurs.map((joueur, rang) => {
                    const cartes = vue.tailles[joueur.id] ?? 0;
                    return (
                        <li
                            key={joueur.id}
                            class={`flex flex-col gap-1 rounded-2xl border-2 bg-surface p-4 ${vue.tour === joueur.id ? 'border-lien' : 'border-brume'} ${joueur.connecte ? '' : 'opacity-60'}`}
                        >
                            <span class="flex items-center gap-3">
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 0 2 2"
                                    class="h-5 w-5 shrink-0"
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
                                <span class="truncate text-2xl font-bold">
                                    {joueur.pseudo}
                                </span>
                            </span>
                            <span class="text-lg text-ardoise">
                                {cartes} carte{cartes > 1 ? 's' : ''} ·{' '}
                                {vue.ouverts.includes(joueur.id)
                                    ? 'a ouvert'
                                    : "n'a pas ouvert"}
                            </span>
                            <span class="text-lg text-ardoise">
                                {vue.scores[joueur.id] ?? 0} points de pénalité
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

export function ManetteRami({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const { main } = salle.partie.privee as VuePrivee;
    const { joueurs } = salle.partie;
    const [choisies, setChoisies] = useState<string[]>([]);
    const [preparees, setPreparees] = useState<Preparee[]>([]);
    const { manche } = vue;
    useEffect(() => {
        setChoisies([]);
        setPreparees([]);
    }, [manche]);
    const id = moi.id ?? '';
    const monTour = vue.tour === id;
    const ouvert = vue.ouverts.includes(id);
    const enMain = (carteId: string) =>
        main.some((carte) => carte.id === carteId);
    const groupes = preparees
        .map((groupe) => ({
            ...groupe,
            cartes: groupe.cartes.filter(enMain),
        }))
        .filter((groupe) => groupe.cartes.length >= 3);
    const reservees = groupes.flatMap((groupe) => groupe.cartes);
    const choix = choisies.filter(
        (carteId) => enMain(carteId) && !reservees.includes(carteId),
    );
    const cartesChoisies = main.filter((carte) => choix.includes(carte.id));
    const lecturesDuChoix = lectures(cartesChoisies);

    function lecturesDAjout(combinaison: Combinaison): Lecture[] {
        return combinaison.genre === 'suite' && cartesChoisies.length > 0
            ? lectures(
                  [
                      ...combinaison.poses.map((pose) => pose.carte),
                      ...cartesChoisies,
                  ],
                  combinaison,
              )
            : [];
    }

    function preparer(debut: number | null) {
        setPreparees([...groupes, { cartes: choix, debut }]);
        setChoisies([]);
    }

    function coup(contenu: object) {
        envoyer({ type: 'coup', coup: contenu });
        setChoisies([]);
    }

    function basculer(carte: Carte) {
        setChoisies(
            choix.includes(carte.id)
                ? choix.filter((autre) => autre !== carte.id)
                : [...choix, carte.id],
        );
    }

    let consigne = `Au tour de ${pseudoDe(joueurs, vue.tour)}.`;
    if (monTour && vue.phase === 'pioche') {
        consigne = 'À toi : pioche une carte ou reprends celle de la défausse.';
    } else if (monTour) {
        consigne = ouvert
            ? 'Étale, complète la table, puis jette une carte pour finir ton tour.'
            : `Pour ouvrir, étale au moins ${String(vue.ouverture)} points d'un coup. Sinon, jette une carte.`;
    }

    return (
        <Cadre>
            <p class="text-sm text-ardoise">
                Manche {vue.manche} de {vue.manches} · {vue.scores[id] ?? 0}{' '}
                points de pénalité
            </p>
            <p class="font-semibold">{consigne}</p>
            {monTour && vue.phase === 'pioche' && (
                <div class="flex flex-col gap-2">
                    <Bouton
                        surClic={() => {
                            coup({ type: 'piocher', source: 'pioche' });
                        }}
                    >
                        Piocher
                    </Bouton>
                    {vue.defausse && (
                        <div class="flex items-center gap-3">
                            <CarteVue carte={vue.defausse} taille="petite" />
                            <div class="flex flex-1 flex-col">
                                <Bouton
                                    variante="discret"
                                    surClic={() => {
                                        coup({
                                            type: 'piocher',
                                            source: 'defausse',
                                        });
                                    }}
                                >
                                    Prendre la défausse
                                </Bouton>
                            </div>
                        </div>
                    )}
                </div>
            )}
            <div class="flex flex-wrap gap-2 pt-3">
                {main.map((carte) =>
                    reservees.includes(carte.id) ? (
                        <span key={carte.id} class="opacity-40">
                            <CarteVue carte={carte} taille="petite" />
                        </span>
                    ) : (
                        <CarteVue
                            key={carte.id}
                            carte={carte}
                            taille="petite"
                            choisie={choix.includes(carte.id)}
                            surClic={() => {
                                basculer(carte);
                            }}
                        />
                    ),
                )}
            </div>
            {monTour && vue.phase === 'jeu' && (
                <div class="flex flex-col gap-2">
                    {lecturesDuChoix.length === 0 ? (
                        <Bouton
                            variante="discret"
                            desactive={choix.length < 3}
                            surClic={() => {
                                preparer(null);
                            }}
                        >
                            Préparer cette combinaison
                        </Bouton>
                    ) : (
                        <>
                            <p class="text-sm font-semibold">
                                Cette suite peut se lire de plusieurs façons.
                                Prépare-la en choisissant la carte que le fou
                                remplace.
                            </p>
                            {lecturesDuChoix.map((lecture) => (
                                <Bouton
                                    key={lecture.debut}
                                    variante="discret"
                                    surClic={() => {
                                        preparer(lecture.debut);
                                    }}
                                >
                                    {nomDeLecture(lecture)}
                                </Bouton>
                            ))}
                        </>
                    )}
                    {groupes.length > 0 && (
                        <div class="flex gap-2">
                            <div class="flex flex-1 flex-col">
                                <Bouton
                                    surClic={() => {
                                        coup({
                                            type: 'etaler',
                                            combinaisons: groupes.map(
                                                (groupe) => groupe.cartes,
                                            ),
                                            debuts: groupes.map(
                                                (groupe) => groupe.debut,
                                            ),
                                        });
                                    }}
                                >
                                    Étaler {groupes.length} combinaison
                                    {groupes.length > 1 ? 's' : ''}
                                </Bouton>
                            </div>
                            <Bouton
                                variante="discret"
                                surClic={() => {
                                    setPreparees([]);
                                }}
                            >
                                Annuler
                            </Bouton>
                        </div>
                    )}
                    <Bouton
                        desactive={choix.length !== 1}
                        surClic={() => {
                            coup({ type: 'defausser', carte: choix[0] });
                            setPreparees([]);
                        }}
                    >
                        Jeter la carte choisie
                    </Bouton>
                </div>
            )}
            {monTour &&
                vue.phase === 'jeu' &&
                ouvert &&
                vue.table.length > 0 && (
                    <div class="flex flex-col gap-3">
                        <p class="text-sm font-semibold">
                            Sur la table : choisis tes cartes, puis une
                            combinaison.
                        </p>
                        {vue.table.map((combinaison, rang) => (
                            <div key={rang} class="flex flex-col gap-1">
                                <div class="flex flex-wrap">
                                    {combinaison.poses.map((pose) => (
                                        <span key={pose.carte.id} class="-mr-4">
                                            <CarteVue
                                                carte={pose.carte}
                                                taille="petite"
                                            />
                                        </span>
                                    ))}
                                </div>
                                <div class="flex flex-wrap gap-2">
                                    {lecturesDAjout(combinaison).length ===
                                    0 ? (
                                        <Bouton
                                            variante="discret"
                                            desactive={choix.length === 0}
                                            surClic={() => {
                                                coup({
                                                    type: 'ajouter',
                                                    combinaison: rang,
                                                    cartes: choix,
                                                });
                                            }}
                                        >
                                            Ajouter ici
                                        </Bouton>
                                    ) : (
                                        lecturesDAjout(combinaison).map(
                                            (lecture) => (
                                                <Bouton
                                                    key={lecture.debut}
                                                    variante="discret"
                                                    surClic={() => {
                                                        coup({
                                                            type: 'ajouter',
                                                            combinaison: rang,
                                                            cartes: choix,
                                                            debut: lecture.debut,
                                                        });
                                                    }}
                                                >
                                                    Ajouter ici :{' '}
                                                    {nomDeLecture(
                                                        lecture,
                                                    ).toLowerCase()}
                                                </Bouton>
                                            ),
                                        )
                                    )}
                                    {combinaison.poses.some(
                                        (pose) => pose.carte.couleur === null,
                                    ) && (
                                        <Bouton
                                            variante="discret"
                                            desactive={choix.length !== 1}
                                            surClic={() => {
                                                coup({
                                                    type: 'echanger',
                                                    combinaison: rang,
                                                    carte: choix[0],
                                                });
                                            }}
                                        >
                                            Prendre le fou
                                        </Bouton>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
        </Cadre>
    );
}
