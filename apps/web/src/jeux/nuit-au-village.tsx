import { useEffect, useState } from 'preact/hooks';
import type { Participant, PropsEcran, PropsManette } from '../temps-reel';
import { Bouton, Carte as Cadre } from '../ui';
import { pseudoDe, useSecondes } from './commun';

type Role = 'loup' | 'villageois' | 'voyante' | 'sorciere' | 'chasseur';
type Cause = 'loups' | 'poison' | 'vote' | 'chasseur';
type Phase =
    | 'roles'
    | 'voyante'
    | 'loups'
    | 'sorciere'
    | 'aube'
    | 'chasseur'
    | 'debat'
    | 'vote'
    | 'verdict'
    | 'fini';

interface Mort {
    joueur: string;
    role: Role;
    cause: Cause;
}

interface VuePublique {
    phase: Phase;
    nuit: number;
    vivants: string[];
    morts: Mort[];
    annonce: string[];
    prets: string[];
    votants: string[];
    votes: Record<string, string> | null;
    tireur: string | null;
    gagnants: 'village' | 'loups' | null;
    composition: Role[];
    roles: Record<string, Role> | null;
}

interface VuePrivee {
    role: Role | null;
    meute: string[];
    votesLoups: Record<string, string>;
    visions: { cible: string; role: Role }[];
    potions: { vie: boolean; mort: boolean } | null;
    victime: string | null;
}

const NOMS_ROLES: Record<Role, string> = {
    loup: 'Loup-garou',
    villageois: 'Villageois',
    voyante: 'Voyante',
    sorciere: 'Sorcière',
    chasseur: 'Chasseur',
};

const ROLES_ANNONCES: Record<Role, string> = {
    loup: 'un loup-garou',
    villageois: 'un villageois',
    voyante: 'la voyante',
    sorciere: 'la sorcière',
    chasseur: 'le chasseur',
};

const AIDES_ROLES: Record<Role, string> = {
    loup: 'Chaque nuit, tu choisis une victime avec ta meute. Le jour, fais-toi passer pour un villageois.',
    villageois:
        'Tu n’as aucun pouvoir, sauf ta voix : démasque les loups et vote.',
    voyante: 'Chaque nuit, tu découvres le rôle d’un joueur.',
    sorciere:
        'Tu as deux potions pour toute la partie : une qui sauve la victime des loups, une qui tue.',
    chasseur: 'Si tu meurs, tu emportes un joueur avec toi.',
};

const CAUSES: Record<Cause, string> = {
    loups: 'dévoré par les loups',
    poison: 'empoisonné',
    vote: 'éliminé par le village',
    chasseur: 'abattu par le chasseur',
};

const RECITS: Record<Phase, string> = {
    roles: 'Chacun découvre son rôle en secret',
    voyante: 'La nuit tombe. La voyante ouvre les yeux',
    loups: 'Les loups-garous choisissent leur proie',
    sorciere: 'La sorcière se réveille',
    aube: 'Le jour se lève',
    chasseur: 'Le chasseur tire une dernière fois',
    debat: 'Le village débat',
    vote: 'Le village vote',
    verdict: 'Le village a tranché',
    fini: 'Partie terminée',
};

function annonce(joueurs: Participant[], vue: VuePublique): string {
    if (vue.phase === 'fini') {
        return vue.gagnants === 'loups'
            ? 'Les loups-garous ont dévoré le village.'
            : 'Le village a chassé tous les loups-garous.';
    }
    if (vue.phase !== 'aube' && vue.phase !== 'verdict') {
        return vue.annonce
            .map((joueur) =>
                vue.morts.find(
                    (autre) =>
                        autre.joueur === joueur && autre.cause === 'chasseur',
                ),
            )
            .map((mort) =>
                mort
                    ? `Le chasseur a emporté ${pseudoDe(joueurs, mort.joueur)} : c’était ${ROLES_ANNONCES[mort.role]}.`
                    : '',
            )
            .join('');
    }
    if (vue.annonce.length === 0) {
        return vue.phase === 'aube'
            ? 'Personne n’est mort cette nuit.'
            : 'Le village n’a pas réussi à se décider.';
    }
    return vue.annonce
        .map((joueur) => {
            const mort = vue.morts.find((autre) => autre.joueur === joueur);
            return `${pseudoDe(joueurs, joueur)} est ${mort ? CAUSES[mort.cause] : 'mort'} : c’était ${mort ? ROLES_ANNONCES[mort.role] : '?'}.`;
        })
        .join(' ');
}

export function EcranVillage({ salle }: PropsEcran) {
    const vue = salle.partie.publique as VuePublique;
    const { joueurs } = salle.partie;
    const secondes = useSecondes(salle.partie);
    const deJour = ['debat', 'vote'].includes(vue.phase);
    const comptes = Object.entries(NOMS_ROLES)
        .map(([role, nom]) => {
            const nombre = vue.composition.filter(
                (autre) => autre === role,
            ).length;
            return nombre > 0 ? `${String(nombre)} ${nom}` : '';
        })
        .filter((texte) => texte !== '')
        .join(' · ');
    return (
        <div class="flex min-h-0 flex-1 flex-col gap-5">
            <div class="flex items-baseline justify-between gap-6">
                <p class="font-main text-5xl text-lien">{RECITS[vue.phase]}</p>
                <p class="shrink-0 text-2xl text-ardoise">
                    {vue.nuit > 0 && `Nuit ${String(vue.nuit)}`}
                    {deJour && secondes !== null && ` · ${String(secondes)} s`}
                </p>
            </div>
            <p class="min-h-20 text-3xl">
                {annonce(joueurs, vue) ||
                    (vue.phase === 'roles'
                        ? `Dans ce village : ${comptes}.`
                        : '')}
                {vue.phase === 'debat' &&
                    `${String(vue.prets.length)} joueur${vue.prets.length > 1 ? 's veulent' : ' veut'} passer au vote.`}
                {vue.phase === 'chasseur' &&
                    `${pseudoDe(joueurs, vue.tireur ?? '')} choisit sa cible.`}
            </p>
            <ul class="grid flex-1 grid-cols-4 content-start gap-3">
                {joueurs.map((joueur) => {
                    const mort = vue.morts.find(
                        (autre) => autre.joueur === joueur.id,
                    );
                    const role = vue.roles?.[joueur.id] ?? mort?.role;
                    const voix = Object.values(vue.votes ?? {}).filter(
                        (cible) => cible === joueur.id,
                    ).length;
                    let etat = '';
                    if (vue.phase === 'vote') {
                        etat = vue.votants.includes(joueur.id) ? 'a voté' : '';
                    } else if (vue.phase === 'roles') {
                        etat = vue.prets.includes(joueur.id) ? 'prêt' : '';
                    } else if (vue.phase === 'verdict' && voix > 0) {
                        etat = `${String(voix)} voix`;
                    }
                    return (
                        <li
                            key={joueur.id}
                            class={`flex flex-col gap-1 rounded-2xl border-2 bg-surface px-4 py-2 ${mort ? 'border-brume opacity-50' : 'border-lien'} ${joueur.connecte ? '' : 'opacity-60'}`}
                        >
                            <span
                                class={`truncate text-2xl font-bold ${mort ? 'line-through' : ''}`}
                            >
                                {joueur.pseudo}
                            </span>
                            <span class="min-h-6 text-lg text-ardoise">
                                {role ? NOMS_ROLES[role] : etat}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function Cibles({
    joueurs,
    cibles,
    verbe,
    notes,
    surChoix,
}: {
    joueurs: Participant[];
    cibles: string[];
    verbe: string;
    notes?: Record<string, string>;
    surChoix: (cible: string) => void;
}) {
    return (
        <div
            class={
                cibles.length > 5
                    ? 'grid grid-cols-2 gap-2 [&_button]:w-full [&_button]:px-1'
                    : 'flex flex-col gap-2'
            }
        >
            {cibles.map((cible) => (
                <Bouton
                    key={cible}
                    variante="discret"
                    surClic={() => {
                        surChoix(cible);
                    }}
                >
                    {cibles.length > 5 ? '' : `${verbe} `}
                    {pseudoDe(joueurs, cible)}
                    {notes?.[cible] ? ` (${notes[cible]})` : ''}
                </Bouton>
            ))}
        </div>
    );
}

export function ManetteVillage({ salle, moi, envoyer }: PropsManette) {
    const vue = salle.partie.publique as VuePublique;
    const prive = salle.partie.privee as VuePrivee;
    const { joueurs } = salle.partie;
    const secondes = useSecondes(salle.partie);
    const [sauver, setSauver] = useState(false);
    const [poison, setPoison] = useState<string | null>(null);
    const id = moi.id ?? '';
    const enVie = vue.vivants.includes(id);
    const autres = vue.vivants.filter((joueur) => joueur !== id);
    const { phase, nuit } = vue;
    useEffect(() => {
        setSauver(false);
        setPoison(null);
    }, [phase, nuit]);

    const coup = (contenu: object) => {
        envoyer({ type: 'coup', coup: contenu });
    };

    const role = prive.role ?? 'villageois';
    const entete = (
        <p class="text-sm text-ardoise">
            Ton rôle : {NOMS_ROLES[role]}
            {!enVie && ' · tu es mort, plus un mot !'}
            {secondes !== null &&
                ['debat', 'vote', 'chasseur'].includes(vue.phase) &&
                ` · ${String(secondes)} s`}
        </p>
    );

    if (vue.phase === 'roles') {
        return (
            <Cadre>
                <p class="font-titre text-3xl font-extrabold">
                    {NOMS_ROLES[role]}
                </p>
                <p>{AIDES_ROLES[role]}</p>
                {prive.meute.length > 1 && (
                    <p class="text-sm">
                        Ta meute :{' '}
                        {prive.meute
                            .map((loup) => pseudoDe(joueurs, loup))
                            .join(', ')}
                        .
                    </p>
                )}
                {vue.prets.includes(id) ? (
                    <p class="text-sm text-ardoise">On attend les autres.</p>
                ) : (
                    <Bouton
                        surClic={() => {
                            coup({ type: 'pret' });
                        }}
                    >
                        J'ai compris
                    </Bouton>
                )}
            </Cadre>
        );
    }

    let corps = (
        <p class="font-semibold">
            {['voyante', 'loups', 'sorciere'].includes(vue.phase)
                ? `${annonce(joueurs, vue)} C’est la nuit. Ferme les yeux et attends.`.trim()
                : annonce(joueurs, vue) || `${RECITS[vue.phase]}.`}
        </p>
    );
    if (enVie && vue.phase === 'voyante' && role === 'voyante') {
        corps = (
            <>
                <p class="font-semibold">De qui veux-tu connaître le rôle ?</p>
                <Cibles
                    joueurs={joueurs}
                    cibles={autres}
                    verbe="Sonder"
                    surChoix={(cible) => {
                        coup({ type: 'sonder', cible });
                    }}
                />
            </>
        );
    } else if (enVie && vue.phase === 'loups' && role === 'loup') {
        const notes: Record<string, string> = {};
        for (const [loup, cible] of Object.entries(prive.votesLoups)) {
            notes[cible] = [notes[cible], pseudoDe(joueurs, loup)]
                .filter(Boolean)
                .join(', ');
        }
        corps =
            id in prive.votesLoups ? (
                <p class="font-semibold">
                    Tu as choisi {pseudoDe(joueurs, prive.votesLoups[id] ?? '')}
                    . La meute finit de se décider.
                </p>
            ) : (
                <>
                    <p class="font-semibold">Qui la meute dévore-t-elle ?</p>
                    <Cibles
                        joueurs={joueurs}
                        cibles={autres.filter(
                            (joueur) => !prive.meute.includes(joueur),
                        )}
                        verbe="Dévorer"
                        notes={notes}
                        surChoix={(cible) => {
                            coup({ type: 'devorer', cible });
                        }}
                    />
                </>
            );
    } else if (enVie && vue.phase === 'sorciere' && role === 'sorciere') {
        corps = (
            <>
                <p class="font-semibold">
                    {prive.victime
                        ? `Les loups ont attaqué ${pseudoDe(joueurs, prive.victime)}.`
                        : 'Les loups n’ont attaqué personne.'}
                </p>
                {prive.victime && prive.potions?.vie && (
                    <Bouton
                        variante={sauver ? 'principal' : 'discret'}
                        surClic={() => {
                            setSauver(!sauver);
                        }}
                    >
                        {sauver
                            ? 'Potion de vie : oui'
                            : 'Utiliser la potion de vie'}
                    </Bouton>
                )}
                {prive.potions?.mort && (
                    <>
                        <p class="text-sm">Potion de mort :</p>
                        <div class="flex flex-wrap gap-2">
                            {autres.map((cible) => (
                                <Bouton
                                    key={cible}
                                    variante={
                                        poison === cible
                                            ? 'principal'
                                            : 'discret'
                                    }
                                    surClic={() => {
                                        setPoison(
                                            poison === cible ? null : cible,
                                        );
                                    }}
                                >
                                    {pseudoDe(joueurs, cible)}
                                </Bouton>
                            ))}
                        </div>
                    </>
                )}
                <Bouton
                    surClic={() => {
                        coup({ type: 'potion', sauver, poison });
                    }}
                >
                    {sauver || poison ? 'Valider' : 'Ne rien faire'}
                </Bouton>
            </>
        );
    } else if (vue.phase === 'chasseur' && vue.tireur === id) {
        corps = (
            <>
                <p class="font-semibold">
                    Tu meurs, mais pas seul. Sur qui tires-tu ?
                </p>
                <Cibles
                    joueurs={joueurs}
                    cibles={vue.vivants}
                    verbe="Tirer sur"
                    surChoix={(cible) => {
                        coup({ type: 'tirer', cible });
                    }}
                />
            </>
        );
    } else if (enVie && vue.phase === 'debat') {
        corps = vue.prets.includes(id) ? (
            <p class="font-semibold">Tu veux voter. On attend la majorité.</p>
        ) : (
            <>
                <p class="font-semibold">
                    Discutez : qui sont les loups-garous ?
                </p>
                <Bouton
                    surClic={() => {
                        coup({ type: 'pret' });
                    }}
                >
                    Passer au vote
                </Bouton>
            </>
        );
    } else if (enVie && vue.phase === 'vote') {
        corps = vue.votants.includes(id) ? (
            <p class="font-semibold">Vote enregistré.</p>
        ) : (
            <>
                <p class="font-semibold">Qui le village élimine-t-il ?</p>
                <Cibles
                    joueurs={joueurs}
                    cibles={autres}
                    verbe="Voter contre"
                    surChoix={(cible) => {
                        coup({ type: 'voter', cible });
                    }}
                />
            </>
        );
    }

    return (
        <Cadre>
            {entete}
            {corps}
            {(vue.phase === 'aube' || vue.phase === 'verdict') && (
                <Bouton
                    surClic={() => {
                        coup({ type: 'suite' });
                    }}
                >
                    Continuer
                </Bouton>
            )}
            {prive.visions.length > 0 && (
                <p class="text-sm">
                    Tes visions :{' '}
                    {prive.visions
                        .map(
                            (vision) =>
                                `${pseudoDe(joueurs, vision.cible)} (${NOMS_ROLES[vision.role]})`,
                        )
                        .join(', ')}
                </p>
            )}
            {prive.meute.length > 1 && (
                <p class="text-sm">
                    Ta meute :{' '}
                    {prive.meute
                        .map((loup) => pseudoDe(joueurs, loup))
                        .join(', ')}
                </p>
            )}
        </Cadre>
    );
}
