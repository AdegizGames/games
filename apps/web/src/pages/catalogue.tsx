import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api';
import { CATEGORIES, FICHES, type Fiche } from '../jeux/catalogue';
import { creditDeMusique, effet } from '../son';
import type { JeuOffert } from '../temps-reel';
import { type ModeRegles, ReglesTele, VideoTele } from './regles';

type Direction = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

const SENS: Record<Direction, [boolean, number]> = {
    ArrowLeft: [true, -1],
    ArrowRight: [true, 1],
    ArrowUp: [false, -1],
    ArrowDown: [false, 1],
};
const FONDS: Record<string, string> = {
    ambiance: 'bg-lavande',
    mots: 'bg-menthe',
    cartes: 'bg-peche',
    plateaux: 'bg-azur',
};
const DELAI_REPOSE_MS = 80;
const TOLERANCE = 0.3;
const ANNEAU =
    'outline-offset-[0.2rem] focus:outline-[0.3rem] focus:outline-lien';

function navigables(): HTMLElement[] {
    const portees = document.querySelectorAll('[data-portee]');
    const racine = portees[portees.length - 1] ?? document;
    return [...racine.querySelectorAll<HTMLElement>('[data-nav]')];
}

function viser(element: HTMLElement | undefined): void {
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: 'center', inline: 'center' });
}

function deplacer(direction: Direction): void {
    const candidats = navigables();
    const actuel = candidats.find(
        (candidat) => candidat === document.activeElement,
    );
    if (!actuel) {
        viser(candidats[0]);
        return;
    }
    const [horizontal, sens] = SENS[direction];
    const depart = actuel.getBoundingClientRect();
    const debut = (cadre: DOMRect, large: boolean) =>
        large ? cadre.left : cadre.top;
    const fin = (cadre: DOMRect, large: boolean) =>
        large ? cadre.right : cadre.bottom;
    const taille = (cadre: DOMRect, large: boolean) =>
        large ? cadre.width : cadre.height;
    let meilleur: HTMLElement | undefined;
    let record = Infinity;
    for (const candidat of candidats) {
        if (candidat === actuel) {
            continue;
        }
        const cadre = candidat.getBoundingClientRect();
        const ecart =
            sens > 0
                ? debut(cadre, horizontal) - fin(depart, horizontal)
                : debut(depart, horizontal) - fin(cadre, horizontal);
        const marge =
            Math.min(taille(cadre, horizontal), taille(depart, horizontal)) *
            TOLERANCE;
        const travers = Math.max(
            0,
            debut(cadre, !horizontal) - fin(depart, !horizontal),
            debut(depart, !horizontal) - fin(cadre, !horizontal),
        );
        const decalage = Math.abs(
            debut(cadre, !horizontal) +
                taille(cadre, !horizontal) / 2 -
                debut(depart, !horizontal) -
                taille(depart, !horizontal) / 2,
        );
        const score = Math.max(ecart, 0) + travers * 3 + decalage / 100;
        if (
            ecart > -marge &&
            (!horizontal || travers === 0) &&
            score < record
        ) {
            meilleur = candidat;
            record = score;
        }
    }
    if (meilleur) {
        effet('nav');
    }
    viser(meilleur);
}

export function useTelecommande(actif: boolean, surRetour: () => void): void {
    const rappel = useRef(surRetour);
    const voulu = useRef(actif);
    const piege = useRef(false);
    const retrait = useRef(false);
    rappel.current = surRetour;
    voulu.current = actif;

    useEffect(() => {
        if (retrait.current || actif === piege.current) {
            return;
        }
        if (actif) {
            window.history.pushState(null, '');
            piege.current = true;
        } else {
            retrait.current = true;
            window.history.back();
        }
    });

    useEffect(() => {
        const surTouche = (evenement: KeyboardEvent) => {
            if (evenement.key in SENS) {
                evenement.preventDefault();
                deplacer(evenement.key as Direction);
            } else if (evenement.key === 'Escape') {
                rappel.current();
            }
        };
        const reposer = () => {
            if (voulu.current && !piege.current && !retrait.current) {
                window.history.pushState(null, '');
                piege.current = true;
            }
        };
        const surRecul = () => {
            piege.current = false;
            if (!retrait.current) {
                rappel.current();
                window.setTimeout(reposer, DELAI_REPOSE_MS);
                return;
            }
            retrait.current = false;
            reposer();
        };
        window.addEventListener('keydown', surTouche);
        window.addEventListener('popstate', surRecul);
        return () => {
            window.removeEventListener('keydown', surTouche);
            window.removeEventListener('popstate', surRecul);
        };
    }, []);
}

export function useFavoris(): [string[], (jeu: string) => void] {
    const [favoris, setFavoris] = useState<string[]>([]);
    const enCours = useRef(new Set<string>());
    const touches = useRef(new Map<string, boolean>());
    useEffect(() => {
        api.favoris().then(
            (liste) => {
                const locaux = touches.current;
                setFavoris([
                    ...liste.filter((jeu) => locaux.get(jeu) !== false),
                    ...[...locaux.keys()].filter(
                        (jeu) => locaux.get(jeu) && !liste.includes(jeu),
                    ),
                ]);
            },
            () => undefined,
        );
    }, []);
    const basculer = (jeu: string) => {
        if (enCours.current.has(jeu)) {
            return;
        }
        enCours.current.add(jeu);
        const ajoute = !favoris.includes(jeu);
        touches.current.set(jeu, ajoute);
        const appliquer = (present: boolean) => {
            setFavoris((avant) => [
                ...avant.filter((autre) => autre !== jeu),
                ...(present ? [jeu] : []),
            ]);
        };
        appliquer(ajoute);
        api.definirFavori(jeu, ajoute)
            .catch(() => {
                touches.current.set(jeu, !ajoute);
                appliquer(!ajoute);
            })
            .finally(() => {
                enCours.current.delete(jeu);
            });
    };
    return [favoris, basculer];
}

function Vignette({
    jeu,
    fiche,
    favori,
    surChoix,
}: {
    jeu: JeuOffert;
    fiche: Fiche;
    favori: boolean;
    surChoix: () => void;
}) {
    return (
        <button
            type="button"
            data-nav
            data-jeu={jeu.id}
            onClick={() => {
                effet('clic');
                surChoix();
            }}
            class={`relative aspect-video w-[14rem] shrink-0 overflow-hidden rounded-[0.9rem] border-[0.15rem] border-encre text-left transition-transform focus:scale-105 ${FONDS[fiche.categorie] ?? ''} ${ANNEAU}`}
        >
            <img
                src={`/jeux/${jeu.id}.jpg`}
                alt=""
                loading="lazy"
                class="absolute inset-0 h-full w-full object-cover"
                onError={(evenement) => {
                    evenement.currentTarget.hidden = true;
                }}
            />
            <span class="absolute inset-x-0 bottom-0 bg-[#0b1220]/85 px-[0.7rem] py-[0.35rem] font-titre text-xl font-extrabold text-[#f4f1e8]">
                {jeu.nom}
            </span>
            {favori && (
                <span class="absolute top-[0.4rem] right-[0.4rem] rounded-full bg-[#0b1220]/85 px-[0.5rem] text-lg text-[#f2d94a]">
                    ★
                </span>
            )}
        </button>
    );
}

function BoutonTele({
    children,
    surClic,
    principal = false,
    inactif = false,
    nom,
}: {
    children: preact.ComponentChildren;
    surClic: () => void;
    principal?: boolean;
    inactif?: boolean;
    nom?: string;
}) {
    return (
        <button
            type="button"
            data-nav
            data-bouton={nom}
            aria-disabled={inactif}
            onClick={() => {
                if (!inactif) {
                    effet('clic');
                    surClic();
                }
            }}
            class={`rounded-[0.9rem] border-[0.15rem] border-encre px-[1.5rem] py-[0.7rem] text-left font-titre text-2xl font-extrabold ${principal ? 'bg-lien text-[#0b1220]' : 'bg-surface text-encre'} ${inactif ? 'opacity-50' : ''} ${ANNEAU}`}
        >
            {children}
        </button>
    );
}

export function Dialogue({
    titre,
    children,
}: {
    titre: string;
    children: preact.ComponentChildren;
}) {
    useEffect(() => {
        const avant = document.activeElement;
        viser(navigables()[0]);
        return () => {
            if (avant instanceof HTMLElement && avant.isConnected) {
                viser(avant);
            }
        };
    }, []);
    return (
        <div
            data-portee
            role="dialog"
            aria-label={titre}
            class="fixed inset-0 z-20 flex items-center justify-center bg-[#0b1220]/80"
        >
            <div class="flex w-[34rem] flex-col gap-[1.2rem] rounded-[1.2rem] border-[0.15rem] border-encre bg-ciel p-[2rem]">
                <p class="font-titre text-4xl font-extrabold">{titre}</p>
                {children}
            </div>
        </div>
    );
}

export { BoutonTele };

function Detail({
    jeu,
    fiche,
    presents,
    favori,
    erreur,
    surJouer,
    surFavori,
    surRegles,
    surVideo,
    surFermeture,
}: {
    jeu: JeuOffert;
    fiche: Fiche;
    presents: number;
    favori: boolean;
    erreur: string;
    surJouer: (reglages: Record<string, number>) => void;
    surFavori: () => void;
    surRegles: () => void;
    surVideo: () => void;
    surFermeture: () => void;
}) {
    const [sansVideo, setSansVideo] = useState(false);
    const [reglages, setReglages] = useState<Record<string, number>>({});
    const options = jeu.options ?? [];
    const possible = presents >= jeu.joueursMin && presents <= jeu.joueursMax;
    const joueurs =
        jeu.joueursMin === jeu.joueursMax
            ? `${String(jeu.joueursMin)} joueurs`
            : `${String(jeu.joueursMin)} à ${String(jeu.joueursMax)} joueurs`;
    const categorie = CATEGORIES.find(({ id }) => id === fiche.categorie)?.nom;

    useEffect(() => {
        viser(
            document.querySelector<HTMLElement>('[data-bouton="jouer"]') ??
                undefined,
        );
    }, []);

    return (
        <div
            data-portee
            role="dialog"
            aria-label={jeu.nom}
            class="fixed inset-0 z-10 flex gap-[2.5rem] overflow-hidden bg-ciel p-[2rem]"
        >
            <div class="-m-[0.6rem] flex min-h-0 w-[43.2rem] shrink-0 flex-col gap-[1.2rem] overflow-hidden p-[0.6rem]">
                <div
                    class={`relative aspect-video overflow-hidden rounded-[1.2rem] border-[0.15rem] border-encre ${FONDS[fiche.categorie] ?? ''}`}
                >
                    <img
                        src={`/jeux/${jeu.id}.jpg`}
                        alt={`Aperçu de ${jeu.nom}`}
                        class="absolute inset-0 h-full w-full object-cover"
                        onError={(evenement) => {
                            evenement.currentTarget.hidden = true;
                        }}
                    />
                    {!sansVideo && (
                        <video
                            src={`/jeux/${jeu.id}.webm`}
                            class="absolute inset-0 h-full w-full object-cover"
                            autoplay
                            muted
                            loop
                            playsInline
                            onError={() => {
                                setSansVideo(true);
                            }}
                        />
                    )}
                </div>
                {options.length > 0 ? (
                    <div class="flex flex-col gap-[0.5rem]">
                        <p class="text-lg text-ardoise">
                            Réglages de la partie (OK pour changer)
                        </p>
                        <div class="grid grid-cols-2 gap-[0.5rem]">
                            {options.map((option) => {
                                const valeur =
                                    reglages[option.id] ?? option.defaut;
                                const rang = option.choix.findIndex(
                                    (choix) => choix.valeur === valeur,
                                );
                                const suivant =
                                    option.choix[
                                        (rang + 1) % option.choix.length
                                    ];
                                return (
                                    <button
                                        key={option.id}
                                        type="button"
                                        data-nav
                                        onClick={() => {
                                            setReglages({
                                                ...reglages,
                                                [option.id]:
                                                    suivant?.valeur ??
                                                    option.defaut,
                                            });
                                        }}
                                        class={`flex flex-col rounded-[0.7rem] border-[0.12rem] border-encre bg-surface px-[0.9rem] py-[0.35rem] text-left ${ANNEAU}`}
                                    >
                                        <span class="text-base text-ardoise">
                                            {option.nom}
                                        </span>
                                        <span class="font-titre text-xl font-extrabold">
                                            {option.choix[rang]?.nom}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <ol class="flex flex-col gap-[0.5rem] text-xl">
                        {fiche.etapes.map((etape, rang) => (
                            <li key={rang} class="flex gap-[0.8rem]">
                                <span class="font-titre font-extrabold text-lien">
                                    {rang + 1}
                                </span>
                                <span>{etape}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </div>
            <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-[0.8rem]">
                <div class="flex min-h-0 flex-1 flex-col gap-[0.8rem] overflow-hidden">
                    <p class="text-xl text-ardoise">
                        {categorie} · {joueurs} · environ {fiche.duree} min
                    </p>
                    <h2 class="font-titre text-5xl font-extrabold">
                        {jeu.nom}
                    </h2>
                    <p class="font-main text-3xl text-lien">{fiche.accroche}</p>
                    <p class="text-xl">{fiche.description}</p>
                    <p class="text-base text-ardoise">
                        {creditDeMusique(jeu.id)}
                    </p>
                </div>
                <div class="flex shrink-0 flex-col gap-[0.6rem]">
                    <p class="min-h-[1.8rem] text-xl text-ardoise">
                        {erreur ||
                            (possible
                                ? `Vous êtes ${String(presents)} : c’est parti !`
                                : `Il faut ${joueurs} : vous êtes ${String(presents)}.`)}
                    </p>
                    <BoutonTele
                        nom="jouer"
                        principal
                        inactif={!possible}
                        surClic={() => {
                            surJouer(reglages);
                        }}
                    >
                        ▶ Jouer
                    </BoutonTele>
                    <div class="grid grid-cols-2 gap-[0.6rem]">
                        <BoutonTele nom="regles" surClic={surRegles}>
                            Lire les règles
                        </BoutonTele>
                        <BoutonTele nom="video" surClic={surVideo}>
                            Vidéo des règles
                        </BoutonTele>
                    </div>
                    <div class="grid grid-cols-2 gap-[0.6rem]">
                        <BoutonTele surClic={surFavori}>
                            {favori ? '★ Favori' : '☆ Mettre en favori'}
                        </BoutonTele>
                        <BoutonTele surClic={surFermeture}>← Retour</BoutonTele>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function Catalogue({
    jeux,
    presents,
    erreur,
    favoris,
    surFavori,
    ouvert,
    surOuverture,
    regles,
    surRegles,
    surJouer,
}: {
    jeux: JeuOffert[];
    presents: number;
    erreur: string;
    favoris: string[];
    surFavori: (jeu: string) => void;
    ouvert: string | null;
    surOuverture: (jeu: string | null) => void;
    regles: ModeRegles;
    surRegles: (mode: ModeRegles) => void;
    surJouer: (jeu: string, reglages: Record<string, number>) => void;
}) {
    const dernier = useRef<string | null>(null);
    const connus = jeux.filter((jeu) => FICHES[jeu.id]);
    const rangees = [
        {
            id: 'favoris',
            nom: 'Tes favoris',
            jeux: favoris.flatMap((id) =>
                connus.filter((jeu) => jeu.id === id),
            ),
        },
        ...CATEGORIES.map(({ id, nom }) => ({
            id,
            nom,
            jeux: connus.filter((jeu) => FICHES[jeu.id]?.categorie === id),
        })),
    ].filter((rangee) => rangee.jeux.length > 0);
    const choisi = connus.find((jeu) => jeu.id === ouvert);
    const pret = connus.length > 0;

    useEffect(() => {
        if (ouvert !== null || !pret) {
            return;
        }
        const cible = dernier.current
            ? document.querySelector<HTMLElement>(
                  `[data-jeu="${dernier.current}"]`,
              )
            : null;
        viser(
            cible ??
                document.querySelector<HTMLElement>('[data-jeu]') ??
                undefined,
        );
    }, [ouvert, pret]);

    return (
        <>
            <div class="flex flex-col gap-[1.4rem]">
                {rangees.map((rangee) => (
                    <section
                        key={rangee.id}
                        class="flex flex-col gap-[0.5rem]"
                        aria-label={rangee.nom}
                    >
                        <h2 class="px-[2.5rem] font-titre text-2xl font-extrabold">
                            {rangee.nom}
                        </h2>
                        <div class="flex gap-[1rem] overflow-x-auto px-[2.5rem] py-[0.6rem] [scrollbar-width:none]">
                            {rangee.jeux.map((jeu) => (
                                <Vignette
                                    key={jeu.id}
                                    jeu={jeu}
                                    fiche={FICHES[jeu.id] as Fiche}
                                    favori={favoris.includes(jeu.id)}
                                    surChoix={() => {
                                        dernier.current = jeu.id;
                                        surOuverture(jeu.id);
                                    }}
                                />
                            ))}
                        </div>
                    </section>
                ))}
            </div>
            {choisi && (
                <Detail
                    key={choisi.id}
                    jeu={choisi}
                    fiche={FICHES[choisi.id] as Fiche}
                    presents={presents}
                    favori={favoris.includes(choisi.id)}
                    erreur={erreur}
                    surJouer={(reglages) => {
                        surJouer(choisi.id, reglages);
                    }}
                    surFavori={() => {
                        surFavori(choisi.id);
                    }}
                    surRegles={() => {
                        surRegles('texte');
                    }}
                    surVideo={() => {
                        surRegles('video');
                    }}
                    surFermeture={() => {
                        surOuverture(null);
                    }}
                />
            )}
            {choisi && regles === 'texte' && (
                <ReglesTele
                    jeu={choisi.id}
                    nom={choisi.nom}
                    surFermeture={() => {
                        surRegles(null);
                    }}
                />
            )}
            {choisi && regles === 'video' && (
                <VideoTele
                    jeu={choisi.id}
                    nom={choisi.nom}
                    surFermeture={() => {
                        surRegles(null);
                    }}
                />
            )}
        </>
    );
}
