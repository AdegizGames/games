import { useEffect, useState } from 'preact/hooks';
import type { Profil } from '../api';
import { ECRANS_DE_JEU } from '../jeux';
import { Classement } from '../jeux/classement';
import { useSalle } from '../temps-reel';
import { Alerte, Bouton, Carte, Champ, Page, Titre } from '../ui';

const MOTIF_PSEUDO = '[\\p{L}\\p{N}_\\-]{3,20}';

export function Manette({ profil }: { profil: Profil }) {
    const { lien, salle, moi, jeux, erreur, raison, envoyer } = useSalle();
    const [code, setCode] = useState(
        window.location.hash.slice(1).toUpperCase(),
    );
    const [pseudo, setPseudo] = useState(profil.pseudo);

    const moiJoueur = salle?.joueurs.find((joueur) => joueur.id === moi?.id);
    const pseudoServeur = moiJoueur?.pseudo;

    useEffect(() => {
        if (pseudoServeur !== undefined) {
            setPseudo(pseudoServeur);
        }
    }, [pseudoServeur]);

    if (lien === 'remplace') {
        return (
            <Page>
                <Titre>Adegiz Games</Titre>
                <Carte>
                    <p>
                        Ta manette est ouverte dans un autre onglet ou sur un
                        autre appareil.
                    </p>
                    <Bouton
                        surClic={() => {
                            window.location.reload();
                        }}
                    >
                        Reprendre ici
                    </Bouton>
                </Carte>
            </Page>
        );
    }

    if (!salle || moi?.role !== 'joueur') {
        return (
            <Page>
                <Titre>Rejoins une salle</Titre>
                <Carte>
                    <form
                        class="flex flex-col gap-4"
                        onSubmit={(evenement) => {
                            evenement.preventDefault();
                            envoyer({ type: 'rejoindre', code, pseudo });
                        }}
                    >
                        <Champ
                            etiquette="Code de la salle"
                            nom="code"
                            type="text"
                            valeur={code}
                            surSaisie={(valeur) => {
                                setCode(valeur.toUpperCase());
                            }}
                            autoComplete="off"
                            aide="Les 4 lettres affichées sur le téléviseur."
                            minLength={4}
                            maxLength={4}
                        />
                        <Champ
                            etiquette="Ton pseudo pour cette partie"
                            nom="pseudo"
                            type="text"
                            valeur={pseudo}
                            surSaisie={setPseudo}
                            autoComplete="off"
                            aide="Celui de ton compte par défaut. Tu peux en changer à chaque partie."
                            minLength={3}
                            maxLength={20}
                            pattern={MOTIF_PSEUDO}
                        />
                        <Alerte message={erreur || raison} />
                        <Bouton type="submit" desactive={lien !== 'ouvert'}>
                            {lien === 'ouvert' ? 'Rejoindre' : 'Connexion…'}
                        </Bouton>
                    </form>
                </Carte>
                <a href="/jumeler" class="text-sm font-semibold text-lien">
                    Connecter un téléviseur
                </a>
                <a href="/" class="text-sm font-semibold text-lien">
                    Retour à l'accueil
                </a>
            </Page>
        );
    }

    const hote = moiJoueur?.hote === true;
    const presents = salle.joueurs.filter((joueur) => joueur.connecte).length;

    if (salle.partie) {
        const jeu = ECRANS_DE_JEU[salle.partie.jeu];
        const { classement } = salle.partie;
        return (
            <Page>
                <header class="flex items-baseline justify-between gap-4">
                    <Titre>
                        {jeux.find((offert) => offert.id === salle.partie?.jeu)
                            ?.nom ?? 'Partie'}
                    </Titre>
                    <span class="text-sm text-ardoise">
                        {lien === 'ouvert' ? salle.code : 'Reconnexion…'}
                    </span>
                </header>
                {classement ? (
                    <Classement
                        joueurs={salle.partie.joueurs}
                        classement={classement}
                        grand={false}
                    />
                ) : jeu ? (
                    <jeu.Manette
                        salle={{ ...salle, partie: salle.partie }}
                        moi={moi}
                        envoyer={envoyer}
                    />
                ) : (
                    <Carte>
                        <p>
                            Ce jeu demande une version plus récente : recharge
                            la page.
                        </p>
                    </Carte>
                )}
                <Alerte message={erreur} />
                {hote ? (
                    <Bouton
                        variante={classement ? 'principal' : 'discret'}
                        surClic={() => {
                            envoyer({ type: 'terminer' });
                        }}
                    >
                        {classement ? 'Retour au salon' : 'Arrêter la partie'}
                    </Bouton>
                ) : (
                    classement && (
                        <p class="text-sm text-ardoise">
                            L'hôte ramène tout le monde au salon.
                        </p>
                    )
                )}
            </Page>
        );
    }

    return (
        <Page>
            <header class="flex items-baseline justify-between gap-4">
                <Titre>Salle {salle.code}</Titre>
                <span class="text-sm text-ardoise">
                    {lien === 'ouvert' ? 'Connecté' : 'Reconnexion…'}
                </span>
            </header>
            <Carte>
                <form
                    class="flex flex-col gap-3"
                    onSubmit={(evenement) => {
                        evenement.preventDefault();
                        envoyer({ type: 'renommer', pseudo });
                    }}
                >
                    <Champ
                        etiquette="Ton pseudo pour cette partie"
                        nom="pseudo"
                        type="text"
                        valeur={pseudo}
                        surSaisie={setPseudo}
                        autoComplete="off"
                        minLength={3}
                        maxLength={20}
                        pattern={MOTIF_PSEUDO}
                    />
                    <Alerte message={erreur} />
                    <Bouton
                        type="submit"
                        variante="discret"
                        desactive={pseudo === pseudoServeur}
                    >
                        Changer de pseudo
                    </Bouton>
                </form>
            </Carte>
            <ul class="flex flex-col gap-2" aria-label="Joueurs">
                {salle.joueurs.map((joueur) => (
                    <li
                        key={joueur.id}
                        class={`flex items-center justify-between gap-3 rounded-xl border-2 border-encre bg-surface px-4 py-3 ${joueur.connecte ? '' : 'opacity-60'}`}
                    >
                        <span class="flex flex-col">
                            <span class="font-semibold">
                                {joueur.pseudo}
                                {joueur.id === moi.id && ' (toi)'}
                            </span>
                            <span class="text-sm text-ardoise">
                                {joueur.connecte
                                    ? joueur.hote
                                        ? 'Hôte'
                                        : 'Dans la salle'
                                    : 'Déconnecté'}
                            </span>
                        </span>
                        {hote && joueur.id !== moi.id && (
                            <Bouton
                                variante="discret"
                                surClic={() => {
                                    envoyer({
                                        type: 'expulser',
                                        joueur: joueur.id,
                                    });
                                }}
                            >
                                Retirer
                            </Bouton>
                        )}
                    </li>
                ))}
            </ul>
            {hote ? (
                <Carte>
                    <p class="font-titre text-xl font-extrabold">
                        Choisis le jeu
                    </p>
                    {jeux.map((jeu) => {
                        const possible =
                            presents >= jeu.joueursMin &&
                            presents <= jeu.joueursMax;
                        return (
                            <div key={jeu.id} class="flex flex-col gap-1">
                                <Bouton
                                    desactive={!possible}
                                    surClic={() => {
                                        envoyer({
                                            type: 'lancer',
                                            jeu: jeu.id,
                                        });
                                    }}
                                >
                                    {jeu.nom}
                                </Bouton>
                                <span class="text-sm text-ardoise">
                                    {jeu.joueursMin} à {jeu.joueursMax} joueurs
                                    {possible ? '' : ' : pas le bon nombre'}
                                </span>
                            </div>
                        );
                    })}
                </Carte>
            ) : (
                <p class="text-sm text-ardoise">
                    L'hôte choisit le jeu. Tu peux encore changer de pseudo.
                </p>
            )}
            {!salle.ecranConnecte && (
                <p class="text-sm text-ardoise">
                    Le téléviseur est déconnecté. La salle ferme dans une minute
                    sans lui.
                </p>
            )}
            <Bouton
                variante="discret"
                surClic={() => {
                    envoyer({ type: 'quitter' });
                }}
            >
                Quitter la salle
            </Bouton>
        </Page>
    );
}
