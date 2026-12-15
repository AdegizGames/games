import { useEffect, useState } from 'preact/hooks';
import { type Profil, api } from '../api';
import { ECRANS_DE_JEU } from '../jeux';
import { Classement } from '../jeux/classement';
import { pointagesDe } from '../jeux/commun';
import { CodeQr } from '../qr';
import { FICHES } from '../jeux/catalogue';
import {
    creditDeMusique,
    useEffetsDePartie,
    useReglagesDuSon,
    useSon,
} from '../son';
import { type SalleEnPartie, useSalle } from '../temps-reel';
import {
    BoutonTele,
    Catalogue,
    Dialogue,
    useFavoris,
    useTelecommande,
} from './catalogue';
import type { ModeRegles } from './regles';

const DELAI_SONDAGE_MS = 2000;
const COULEURS = ['bg-azur', 'bg-menthe', 'bg-lavande', 'bg-peche'];

function formater(code: string): string {
    return `${code.slice(0, 3)}-${code.slice(3)}`;
}

function Cadre({ children }: { children: preact.ComponentChildren }) {
    return (
        <main class="flex min-h-dvh flex-col items-center justify-center gap-10 p-12 text-center">
            {children}
        </main>
    );
}

function Jumelage({
    surConnexion,
}: {
    surConnexion: (profil: Profil) => void;
}) {
    const [code, setCode] = useState('');
    const [panne, setPanne] = useState(false);

    useEffect(() => {
        let actif = true;
        let minuterie = 0;
        let secret = '';

        const demander = async () => {
            try {
                const demande = await api.demanderJumelage();
                secret = demande.secret;
                if (actif) {
                    setCode(demande.code);
                    setPanne(false);
                }
            } catch {
                secret = '';
                if (actif) {
                    setPanne(true);
                }
            }
        };

        const sonder = async () => {
            try {
                if (secret === '') {
                    await demander();
                } else {
                    const reponse = await api.etatJumelage(secret);
                    if (reponse.etat === 'approuve' && reponse.profil) {
                        surConnexion(reponse.profil);
                        return;
                    }
                    if (reponse.etat === 'expire') {
                        await demander();
                    }
                }
            } catch {
                if (actif) {
                    setPanne(true);
                }
            }
            if (actif) {
                minuterie = window.setTimeout(
                    () => void sonder(),
                    DELAI_SONDAGE_MS,
                );
            }
        };

        void sonder();
        return () => {
            actif = false;
            window.clearTimeout(minuterie);
        };
    }, [surConnexion]);

    return (
        <Cadre>
            <h1 class="font-titre text-7xl font-extrabold">GameJam</h1>
            <p class="font-main text-5xl text-lien">connecte ce téléviseur</p>
            {code === '' ? (
                <p class="text-2xl text-ardoise">
                    {panne
                        ? 'Le serveur ne répond pas. Nouvel essai en cours…'
                        : 'Préparation du code…'}
                </p>
            ) : (
                <div class="flex flex-wrap items-center justify-center gap-12">
                    <div class="h-64 w-64">
                        <CodeQr
                            texte={`${window.location.origin}/jumeler#${code}`}
                            etiquette="Code QR pour connecter ce téléviseur"
                        />
                    </div>
                    <div class="flex max-w-xl flex-col items-start gap-4 text-left">
                        <p class="text-2xl text-ardoise">
                            Avec ton cellulaire, lis le code QR, ou ouvre
                        </p>
                        <p class="font-titre text-3xl font-extrabold">
                            {window.location.host}/jumeler
                        </p>
                        <p class="text-2xl text-ardoise">et entre ce code :</p>
                        <p class="rounded-2xl border-2 border-encre bg-surface px-8 py-4 font-titre text-7xl font-extrabold tracking-widest shadow-carte">
                            {formater(code)}
                        </p>
                    </div>
                </div>
            )}
        </Cadre>
    );
}

function Partie({
    salle,
    nom,
    surRetour,
}: {
    salle: SalleEnPartie;
    nom: string;
    surRetour: () => void;
}) {
    const jeu = ECRANS_DE_JEU[salle.partie.jeu];
    const { classement } = salle.partie;
    useEffetsDePartie(
        salle.partie.publique,
        FICHES[salle.partie.jeu]?.categorie ?? 'ambiance',
        salle.partie.resteMs,
        classement !== null,
    );
    return (
        <main class="flex h-dvh flex-col gap-6 overflow-hidden p-8">
            <header class="flex items-baseline justify-between gap-8">
                <h1 class="font-titre text-5xl font-extrabold">{nom}</h1>
                <span class="text-2xl text-ardoise">Salle {salle.code}</span>
            </header>
            {classement ? (
                <div
                    data-portee
                    class="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8"
                >
                    <p class="font-main text-6xl text-lien">
                        la partie est finie
                    </p>
                    <Classement
                        joueurs={salle.partie.joueurs}
                        classement={classement}
                        grand
                        pointages={pointagesDe(
                            salle.partie.publique,
                            salle.partie.joueurs,
                        )}
                        ensemble={
                            jeu?.ensemble?.(salle.partie.publique) ?? null
                        }
                    />
                    <BoutonTele principal nom="retour" surClic={surRetour}>
                        Retour aux jeux
                    </BoutonTele>
                </div>
            ) : jeu ? (
                <jeu.Ecran salle={salle} />
            ) : (
                <p class="text-3xl text-ardoise">
                    Ce jeu demande une version plus récente : recharge la page.
                </p>
            )}
        </main>
    );
}

function Salon({ profil }: { profil: Profil }) {
    const { lien, salle, jeux, erreur, envoyer } = useSalle();
    const [favoris, basculerFavori] = useFavoris();
    const [ouvert, setOuvert] = useState<string | null>(null);
    const [regles, setRegles] = useState<ModeRegles>(null);
    const [arret, setArret] = useState(false);
    const [menu, setMenu] = useState(false);
    const partie = salle?.partie ?? null;
    const son = useReglagesDuSon();
    useSon(regles === 'video' ? null : (partie?.jeu ?? 'menu'));
    const enJeu = partie !== null;
    const fini = partie?.classement != null;

    useEffect(() => {
        if (lien === 'ouvert' && !salle) {
            envoyer({ type: 'creer' });
        }
    }, [lien, salle, envoyer]);

    useEffect(() => {
        setArret(false);
        if (enJeu) {
            setOuvert(null);
            setRegles(null);
        }
    }, [enJeu]);

    useEffect(() => {
        if (fini) {
            document
                .querySelector<HTMLElement>('[data-bouton="retour"]')
                ?.focus();
        }
    }, [fini]);

    useTelecommande(enJeu || ouvert !== null || menu, () => {
        if (menu) {
            setMenu(false);
        } else if (regles) {
            setRegles(null);
        } else if (fini) {
            envoyer({ type: 'terminer' });
        } else if (enJeu) {
            setArret((avant) => !avant);
        } else {
            setOuvert(null);
        }
    });

    async function deconnecter() {
        await api.deconnexion().catch(() => undefined);
        window.location.reload();
    }

    if (lien === 'remplace') {
        return (
            <Cadre>
                <p class="text-3xl text-ardoise">
                    Ce compte affiche déjà une salle sur un autre écran.
                </p>
            </Cadre>
        );
    }

    if (!salle) {
        return (
            <Cadre>
                <p class="text-3xl text-ardoise">Ouverture de la salle…</p>
            </Cadre>
        );
    }

    if (salle.partie) {
        return (
            <>
                <Partie
                    salle={{ ...salle, partie: salle.partie }}
                    nom={
                        jeux.find((jeu) => jeu.id === salle.partie?.jeu)?.nom ??
                        'GameJam'
                    }
                    surRetour={() => {
                        envoyer({ type: 'terminer' });
                    }}
                />
                {arret && (
                    <Dialogue titre="Arrêter la partie ?">
                        <BoutonTele
                            principal
                            surClic={() => {
                                setArret(false);
                            }}
                        >
                            Continuer à jouer
                        </BoutonTele>
                        <BoutonTele
                            surClic={() => {
                                envoyer({ type: 'terminer' });
                            }}
                        >
                            Arrêter et revenir aux jeux
                        </BoutonTele>
                    </Dialogue>
                )}
            </>
        );
    }

    const presents = salle.joueurs.filter((joueur) => joueur.connecte);

    return (
        <main class="flex h-dvh flex-col gap-[1rem] overflow-y-auto pb-[2.5rem]">
            <header class="flex items-center justify-between gap-[2rem] px-[2.5rem] pt-[1.8rem]">
                <div class="flex min-w-0 flex-col gap-[0.4rem]">
                    <h1 class="font-titre text-4xl font-extrabold">GameJam</h1>
                    {salle.joueurs.length === 0 ? (
                        <p class="font-main text-3xl text-lien">
                            rejoins la salle avec ton cellulaire
                        </p>
                    ) : (
                        <ul
                            class="flex flex-wrap gap-[0.5rem]"
                            aria-label="Joueurs"
                        >
                            {salle.joueurs.map((joueur, rang) => (
                                <li
                                    key={joueur.id}
                                    class={`rounded-full border-[0.12rem] border-encre px-[0.9rem] py-[0.15rem] text-xl font-semibold text-[#0b1220] ${COULEURS[rang % COULEURS.length] ?? ''} ${joueur.connecte ? '' : 'opacity-50'}`}
                                >
                                    {joueur.pseudo}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <div class="flex shrink-0 items-center gap-[1.2rem]">
                    <button
                        type="button"
                        data-nav
                        onClick={() => {
                            setMenu(true);
                        }}
                        class="rounded-[0.8rem] border-[0.12rem] border-encre bg-surface px-[1rem] py-[0.5rem] text-lg font-semibold text-encre outline-offset-[0.2rem] focus:outline-[0.3rem] focus:outline-lien"
                    >
                        Téléviseur de {profil.pseudo}
                    </button>
                    <div class="flex flex-col items-end">
                        <span class="text-lg text-ardoise">
                            {window.location.host}/manette
                        </span>
                        <span class="font-titre text-6xl font-extrabold tracking-widest">
                            {salle.code}
                        </span>
                    </div>
                    <div class="h-[6.5rem] w-[6.5rem]">
                        <CodeQr
                            texte={`${window.location.origin}/manette#${salle.code}`}
                            etiquette="Code QR pour rejoindre la salle"
                        />
                    </div>
                </div>
            </header>
            <Catalogue
                jeux={jeux}
                presents={presents.length}
                erreur={erreur}
                favoris={favoris}
                surFavori={basculerFavori}
                ouvert={ouvert}
                surOuverture={setOuvert}
                regles={regles}
                surRegles={setRegles}
                surJouer={(jeu, options) => {
                    envoyer({ type: 'lancer', jeu, options });
                }}
            />
            {menu && (
                <Dialogue titre={`Téléviseur de ${profil.pseudo}`}>
                    <BoutonTele
                        principal
                        surClic={() => {
                            setMenu(false);
                        }}
                    >
                        Retour aux jeux
                    </BoutonTele>
                    <BoutonTele
                        surClic={() => {
                            son.basculer('musique');
                        }}
                    >
                        Musique : {son.musiqueActive ? 'oui' : 'non'}
                    </BoutonTele>
                    <BoutonTele
                        surClic={() => {
                            son.basculer('effets');
                        }}
                    >
                        Effets sonores : {son.effetsActifs ? 'oui' : 'non'}
                    </BoutonTele>
                    <BoutonTele surClic={() => void deconnecter()}>
                        Déconnecter ce téléviseur
                    </BoutonTele>
                    <p class="text-base text-ardoise">
                        {creditDeMusique('menu')}. Le morceau de chaque jeu est
                        crédité sur sa fiche.
                    </p>
                </Dialogue>
            )}
        </main>
    );
}

export function Tele() {
    const [profil, setProfil] = useState<Profil | null | undefined>(undefined);

    useEffect(() => {
        api.moi().then(setProfil, () => {
            setProfil(null);
        });
    }, []);

    if (profil === undefined) {
        return (
            <Cadre>
                <p class="text-3xl text-ardoise">Chargement…</p>
            </Cadre>
        );
    }
    if (profil?.appareil !== 'tele') {
        return <Jumelage surConnexion={setProfil} />;
    }
    return <Salon profil={profil} />;
}
