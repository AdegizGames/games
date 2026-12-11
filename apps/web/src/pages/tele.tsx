import { useEffect, useState } from 'preact/hooks';
import { type Profil, api } from '../api';
import { ECRANS_DE_JEU } from '../jeux';
import { Classement } from '../jeux/classement';
import { CodeQr } from '../qr';
import { type SalleEnPartie, useSalle } from '../temps-reel';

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
            <h1 class="font-titre text-7xl font-extrabold">Adegiz Games</h1>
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

function Partie({ salle, nom }: { salle: SalleEnPartie; nom: string }) {
    const jeu = ECRANS_DE_JEU[salle.partie.jeu];
    const { classement } = salle.partie;
    return (
        <main class="flex h-dvh flex-col gap-6 overflow-hidden p-8">
            <header class="flex items-baseline justify-between gap-8">
                <h1 class="font-titre text-5xl font-extrabold">{nom}</h1>
                <span class="text-2xl text-ardoise">Salle {salle.code}</span>
            </header>
            {classement ? (
                <div class="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8">
                    <p class="font-main text-6xl text-lien">
                        la partie est finie
                    </p>
                    <Classement
                        joueurs={salle.partie.joueurs}
                        classement={classement}
                        grand
                    />
                    <p class="text-2xl text-ardoise">
                        L'hôte ramène tout le monde au salon depuis son
                        cellulaire.
                    </p>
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
    const { lien, salle, jeux, envoyer } = useSalle();

    useEffect(() => {
        if (lien === 'ouvert' && !salle) {
            envoyer({ type: 'creer' });
        }
    }, [lien, salle, envoyer]);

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
            <Partie
                salle={{ ...salle, partie: salle.partie }}
                nom={
                    jeux.find((jeu) => jeu.id === salle.partie?.jeu)?.nom ??
                    'Adegiz Games'
                }
            />
        );
    }

    return (
        <main class="flex min-h-dvh flex-col gap-10 p-12">
            <header class="flex flex-wrap items-center justify-between gap-8">
                <div class="flex flex-col gap-2">
                    <h1 class="font-titre text-6xl font-extrabold">
                        Adegiz Games
                    </h1>
                    <p class="font-main text-4xl text-lien">
                        rejoins la salle avec ton cellulaire
                    </p>
                </div>
                <div class="flex items-center gap-8">
                    <div class="flex flex-col items-end gap-2">
                        <span class="text-xl text-ardoise">
                            {window.location.host}/manette
                        </span>
                        <span class="rounded-2xl border-2 border-encre bg-surface px-8 py-3 font-titre text-8xl font-extrabold tracking-widest shadow-carte">
                            {salle.code}
                        </span>
                    </div>
                    <div class="h-48 w-48">
                        <CodeQr
                            texte={`${window.location.origin}/manette#${salle.code}`}
                            etiquette="Code QR pour rejoindre la salle"
                        />
                    </div>
                </div>
            </header>
            <section class="flex flex-1 flex-col gap-6" aria-label="Joueurs">
                {salle.joueurs.length === 0 ? (
                    <p class="text-3xl text-ardoise">En attente des joueurs…</p>
                ) : (
                    <ul class="grid grid-cols-2 gap-6 lg:grid-cols-4">
                        {salle.joueurs.map((joueur, rang) => (
                            <li
                                key={joueur.id}
                                class={`flex flex-col gap-2 rounded-2xl border-2 border-encre p-6 shadow-petite ${COULEURS[rang % COULEURS.length] ?? ''} ${joueur.connecte ? '' : 'opacity-50'}`}
                            >
                                <span class="font-main text-5xl">
                                    {joueur.pseudo}
                                </span>
                                <span class="text-lg font-semibold">
                                    {joueur.connecte
                                        ? joueur.hote
                                            ? 'Hôte de la salle'
                                            : 'Dans la salle'
                                        : 'Déconnecté'}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <footer class="flex items-center justify-between text-lg text-ardoise">
                <span>Téléviseur de {profil.pseudo}</span>
                <button
                    type="button"
                    class="rounded-xl border-2 border-encre bg-surface px-4 py-2 font-semibold text-encre focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-lien"
                    onClick={() => void deconnecter()}
                >
                    Déconnecter ce téléviseur
                </button>
            </footer>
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
