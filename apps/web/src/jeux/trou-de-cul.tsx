import { useState } from 'preact/hooks';
import type { Participant, PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre } from '../ui';
import { type Carte, CarteVue, nomDeValeur } from './cartes';
import { COULEURS_JOUEURS, pseudoDe } from './commun';
import { MainLibre } from './main-libre';

interface Pli {
    cartes: Carte[];
    force: number;
    par: string;
}

interface Don {
    de: string;
    vers: string;
    nombre: number;
}

interface VuePublique {
    manche: number;
    manches: number;
    phase: 'echange' | 'jeu' | 'fini';
    pli: Pli | null;
    passes: string[];
    tour: string;
    sortis: string[];
    rangs: string[];
    points: Record<string, number>;
    tailles: Record<string, number>;
    dons: Don[];
    dernier: { joueur: string; action: string } | null;
}

interface VuePrivee {
    main: Carte[];
}

function titre(rangs: string[], joueur: string): string {
    const rang = rangs.indexOf(joueur);
    if (rang < 0) {
        return '';
    }
    if (rang === 0) {
        return 'Président';
    }
    if (rang === rangs.length - 1) {
        return "Trou d'cul";
    }
    if (rangs.length > 3 && rang === 1) {
        return 'Vice-président';
    }
    if (rangs.length > 3 && rang === rangs.length - 2) {
        return 'Secrétaire';
    }
    return 'Neutre';
}

function decrirePli(pli: Pli): string {
    const premiere = pli.cartes[0];
    if (!premiere) {
        return '';
    }
    const { valeur } = premiere;
    if (pli.cartes.length === 1) {
        return `${valeur === 12 ? 'une' : 'un'} ${nomDeValeur(valeur, false)}`;
    }
    const groupes = ['', '', 'une paire', 'un brelan', 'un carré'];
    const liaison = valeur === 1 ? "d'" : 'de ';
    return `${groupes[pli.cartes.length] ?? ''} ${liaison}${nomDeValeur(valeur, true)}`;
}

function recit(joueurs: Participant[], vue: VuePublique): string {
    if (vue.phase === 'echange') {
        return vue.dons
            .map(
                (don) =>
                    `${pseudoDe(joueurs, don.de)} rend ${String(don.nombre)} carte${don.nombre > 1 ? 's' : ''} à ${pseudoDe(joueurs, don.vers)}`,
            )
            .join(' · ');
    }
    if (!vue.dernier) {
        return 'Le 3 de trèfle ouvre la partie.';
    }
    const qui = pseudoDe(joueurs, vue.dernier.joueur);
    if (vue.dernier.action === 'passe') {
        return `${qui} passe.`;
    }
    if (vue.dernier.action === 'nettoie') {
        return `${qui} nettoie la table avec un 2 et rejoue.`;
    }
    if (vue.dernier.action === 'donne') {
        return `${qui} a rendu ses cartes.`;
    }
    return vue.pli
        ? `${qui} joue ${decrirePli(vue.pli)}.`
        : `${qui} a joué. La table est vide.`;
}

function statut(vue: VuePublique, joueur: string): string {
    const sortie = vue.sortis.indexOf(joueur);
    if (sortie >= 0) {
        return `Sorti en ${String(sortie + 1)}${sortie === 0 ? 'er' : 'e'}`;
    }
    if (vue.phase === 'jeu' && vue.tour === joueur) {
        return 'À lui de jouer';
    }
    if (vue.passes.includes(joueur)) {
        return 'A passé';
    }
    const cartes = vue.tailles[joueur] ?? 0;
    return `${String(cartes)} carte${cartes > 1 ? 's' : ''}`;
}

export function EcranTrou({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-6">
            <div class="flex items-baseline justify-between gap-6">
                <p class="font-main text-5xl text-lien">
                    {vue.phase === 'echange'
                        ? 'échange des cartes'
                        : `au tour de ${pseudoDe(joueurs, vue.tour)}`}
                </p>
                <p class="text-2xl text-ardoise">
                    Manche {vue.manche} de {vue.manches}
                </p>
            </div>
            <div class="flex min-h-0 flex-1 items-center justify-center gap-8">
                {vue.pli ? (
                    <div class="flex gap-4">
                        {vue.pli.cartes.map((carte) => (
                            <CarteVue
                                key={carte.id}
                                carte={carte}
                                taille="grande"
                            />
                        ))}
                    </div>
                ) : (
                    <p class="rounded-2xl border-2 border-dashed border-brume px-10 py-8 text-3xl text-ardoise">
                        Table vide
                    </p>
                )}
                <div class="flex max-w-md flex-col gap-3">
                    <p class="text-3xl">{recit(joueurs, vue)}</p>
                    <p class="text-xl text-ardoise">
                        Même nombre de cartes, plus fortes, ou on passe. Le 2
                        nettoie la table.
                    </p>
                </div>
            </div>
            <ul
                class="grid gap-4"
                style={{
                    gridTemplateColumns: `repeat(${String(joueurs.length)}, minmax(0, 1fr))`,
                }}
            >
                {joueurs.map((joueur, rang) => {
                    const actif = vue.phase === 'jeu' && vue.tour === joueur.id;
                    return (
                        <li
                            key={joueur.id}
                            class={`flex flex-col gap-1 rounded-2xl border-2 bg-surface p-4 ${actif ? 'border-lien' : 'border-brume'} ${joueur.connecte ? '' : 'opacity-60'}`}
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
                            <span class="text-lg font-semibold text-lien">
                                {titre(vue.rangs, joueur.id) || ' '}
                            </span>
                            <span class="text-lg text-ardoise">
                                {statut(vue, joueur.id)} ·{' '}
                                {vue.points[joueur.id] ?? 0} pt
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

export function ManetteTrou({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const { main } = salle.partie.privee as VuePrivee;
    const { joueurs } = salle.partie;
    const [choisies, setChoisies] = useState<string[]>([]);
    const id = moi.id ?? '';
    const don = vue.dons.find((candidat) => candidat.de === id);
    const monTour = vue.phase === 'jeu' && vue.tour === id;
    const choix = choisies.filter((carteId) =>
        main.some((carte) => carte.id === carteId),
    );

    function basculer(carte: Carte) {
        if (choix.includes(carte.id)) {
            setChoisies(choix.filter((autre) => autre !== carte.id));
            return;
        }
        const memeValeur =
            don !== undefined ||
            choix.every(
                (autre) =>
                    main.find((candidate) => candidate.id === autre)?.valeur ===
                    carte.valeur,
            );
        setChoisies(memeValeur ? [...choix, carte.id] : [carte.id]);
    }

    function envoyerCoup(type: 'jouer' | 'donner') {
        envoyer({ type: 'coup', coup: { type, cartes: choix } });
        setChoisies([]);
    }

    let consigne = `Au tour de ${pseudoDe(joueurs, vue.tour)}.`;
    if (don) {
        consigne = `Choisis ${String(don.nombre)} carte${don.nombre > 1 ? 's' : ''} à rendre à ${pseudoDe(joueurs, don.vers)}.`;
    } else if (vue.phase === 'echange') {
        consigne = 'Échange des cartes en cours.';
    } else if (vue.sortis.includes(id)) {
        consigne = 'Tu es sorti. Bien joué!';
    } else if (monTour) {
        consigne = vue.pli
            ? `À toi : bats ${decrirePli(vue.pli)}, ou passe.`
            : 'À toi : ouvre avec ce que tu veux.';
    }

    return (
        <Cadre>
            <div class="flex items-baseline justify-between gap-3">
                <p class="font-titre text-xl font-extrabold">
                    {titre(vue.rangs, id) || `Manche ${String(vue.manche)}`}
                </p>
                <p class="text-sm text-ardoise">
                    {vue.points[id] ?? 0} pt · manche {vue.manche} de{' '}
                    {vue.manches}
                </p>
            </div>
            <p class="font-semibold">{consigne}</p>
            <MainLibre
                cartes={main}
                cle={`${salle.code}-trou-de-cul`}
                classe="flex flex-wrap gap-2 pt-3"
                rendu={(carte) => (
                    <CarteVue
                        carte={carte}
                        taille="petite"
                        choisie={choix.includes(carte.id)}
                        surClic={() => {
                            basculer(carte);
                        }}
                    />
                )}
            />
            {don ? (
                <Bouton
                    desactive={choix.length !== don.nombre}
                    surClic={() => {
                        envoyerCoup('donner');
                    }}
                >
                    Rendre ces cartes
                </Bouton>
            ) : (
                <div class="flex gap-3">
                    <div class="flex flex-1 flex-col">
                        <Bouton
                            desactive={!monTour || choix.length === 0}
                            surClic={() => {
                                envoyerCoup('jouer');
                            }}
                        >
                            Jouer
                        </Bouton>
                    </div>
                    <div class="flex flex-1 flex-col">
                        <Bouton
                            variante="discret"
                            desactive={!monTour || !vue.pli}
                            surClic={() => {
                                envoyer({
                                    type: 'coup',
                                    coup: { type: 'passer' },
                                });
                                setChoisies([]);
                            }}
                        >
                            Passer
                        </Bouton>
                    </div>
                </div>
            )}
        </Cadre>
    );
}
