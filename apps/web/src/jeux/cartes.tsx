export interface Carte {
    id: string;
    valeur: number;
    couleur: 'P' | 'C' | 'K' | 'T' | null;
}

const FIGURES: Record<number, string> = { 1: 'A', 11: 'V', 12: 'D', 13: 'R' };
const SYMBOLES = { P: '♠', C: '♥', K: '♦', T: '♣' };
const NOMS = { P: 'pique', C: 'cœur', K: 'carreau', T: 'trèfle' };
const NOMS_FIGURES: Record<number, string> = {
    1: 'As',
    11: 'Valet',
    12: 'Dame',
    13: 'Roi',
};

export function nomDeCarte(carte: Carte, fou = 'Fou'): string {
    if (carte.couleur === null) {
        return fou;
    }
    return `${NOMS_FIGURES[carte.valeur] ?? String(carte.valeur)} de ${NOMS[carte.couleur]}`;
}

export function nomDeValeur(valeur: number, pluriel: boolean): string {
    const nom = (NOMS_FIGURES[valeur] ?? String(valeur)).toLowerCase();
    return pluriel && valeur > 10 ? `${nom}s` : nom;
}

const TAILLES = {
    mini: 'h-12 w-full text-base rounded-md',
    petite: 'h-16 w-11 text-lg rounded-lg',
    moyenne: 'h-24 w-16 text-2xl rounded-xl',
    grande: 'h-44 w-32 text-6xl rounded-2xl',
};

export function CarteVue({
    carte,
    taille,
    choisie = false,
    fou = 'Fou',
    surClic,
}: {
    carte: Carte;
    taille: keyof typeof TAILLES;
    choisie?: boolean;
    fou?: string;
    surClic?: () => void;
}) {
    const rouge = carte.couleur === 'C' || carte.couleur === 'K';
    const fond = choisie
        ? '-translate-y-3 bg-[#6ee7c5]'
        : carte.couleur === null
          ? 'bg-[#c4b5fd]'
          : 'bg-white';
    const classes = `${TAILLES[taille]} flex shrink-0 flex-col items-center justify-center border-2 border-[#0f2240] font-titre leading-none font-extrabold ${rouge ? 'text-[#b3261e]' : 'text-[#0f2240]'} ${fond}`;
    const contenu = (
        <>
            <span>
                {carte.couleur === null
                    ? fou.charAt(0)
                    : (FIGURES[carte.valeur] ?? carte.valeur)}
            </span>
            <span aria-hidden="true">
                {carte.couleur === null ? '★' : SYMBOLES[carte.couleur]}
            </span>
        </>
    );
    if (!surClic) {
        return (
            <span
                class={classes}
                role="img"
                aria-label={nomDeCarte(carte, fou)}
            >
                {contenu}
            </span>
        );
    }
    return (
        <button
            type="button"
            class={`${classes} transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2b59ff]`}
            aria-label={nomDeCarte(carte, fou)}
            aria-pressed={choisie}
            onClick={surClic}
        >
            {contenu}
        </button>
    );
}
