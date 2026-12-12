import { useEffect, useRef, useState } from 'preact/hooks';

type Perc = 'aucune' | 'douce' | 'swing' | 'marche';
type Motif = 'montant' | 'alterne' | 'rare' | 'carillon';

interface Ambiance {
    tempo: number;
    tonique: number;
    gamme: number[];
    accords: number[];
    motif: Motif;
    perc: Perc;
    timbre: OscillatorType;
    nappe: number;
    balance: number;
}

export type Effet =
    | 'nav'
    | 'clic'
    | 'des'
    | 'carte'
    | 'pion'
    | 'bulle'
    | 'tour'
    | 'alerte'
    | 'bon'
    | 'victoire';

const MAJEUR = [0, 2, 4, 5, 7, 9, 11];
const MINEUR = [0, 2, 3, 5, 7, 8, 10];
const DORIEN = [0, 2, 3, 5, 7, 9, 10];
const LYDIEN = [0, 2, 4, 6, 7, 9, 11];
const PENTA = [0, 2, 4, 7, 9, 12, 14];

const ambiance = (
    tempo: number,
    tonique: number,
    gamme: number[],
    accords: number[],
    motif: Motif,
    perc: Perc,
    timbre: OscillatorType = 'triangle',
    nappe = 0.5,
    balance = 0,
): Ambiance => ({
    tempo,
    tonique,
    gamme,
    accords,
    motif,
    perc,
    timbre,
    nappe,
    balance,
});

const AMBIANCES: Record<string, Ambiance> = {
    menu: ambiance(92, 60, MAJEUR, [0, 5, 3, 4], 'alterne', 'douce'),
    'serpents-echelles': ambiance(
        118,
        62,
        MAJEUR,
        [0, 3, 4, 0],
        'montant',
        'marche',
    ),
    'trou-de-cul': ambiance(104, 57, DORIEN, [0, 3, 0, 4], 'alterne', 'swing'),
    'sans-pitie': ambiance(
        128,
        57,
        MINEUR,
        [0, 5, 3, 4],
        'montant',
        'marche',
        'square',
        0.3,
    ),
    'rami-des-fous': ambiance(96, 60, MAJEUR, [0, 5, 1, 4], 'alterne', 'swing'),
    'poker-de-cuisine': ambiance(
        84,
        55,
        DORIEN,
        [0, 3, 6, 4],
        'rare',
        'swing',
        'triangle',
        0.6,
        0.3,
    ),
    'abece-choc': ambiance(124, 64, MAJEUR, [0, 4, 5, 3], 'montant', 'marche'),
    'mot-mystere': ambiance(88, 62, LYDIEN, [0, 1, 0, 4], 'carillon', 'aucune'),
    'secoue-lettres': ambiance(
        132,
        60,
        PENTA,
        [0, 2, 3, 2],
        'montant',
        'marche',
    ),
    'ptit-bac': ambiance(112, 65, MAJEUR, [0, 3, 1, 4], 'alterne', 'douce'),
    'tuiles-et-lettres': ambiance(
        76,
        60,
        LYDIEN,
        [0, 4, 1, 0],
        'carillon',
        'aucune',
        'sine',
        0.7,
    ),
    gribouillis: ambiance(116, 67, MAJEUR, [0, 5, 3, 4], 'alterne', 'douce'),
    'fil-rouge': ambiance(
        92,
        57,
        MINEUR,
        [0, 5, 6, 4],
        'rare',
        'douce',
        'triangle',
        0.7,
    ),
    'entre-deux': ambiance(100, 62, DORIEN, [0, 3, 4, 3], 'alterne', 'swing'),
    nuancier: ambiance(
        84,
        64,
        LYDIEN,
        [0, 1, 4, 0],
        'carillon',
        'aucune',
        'sine',
        0.8,
    ),
    'nuit-au-village': ambiance(
        60,
        50,
        MINEUR,
        [0, 5, 3, 4],
        'rare',
        'aucune',
        'sine',
        0.9,
    ),
    'songe-creux': ambiance(
        70,
        60,
        LYDIEN,
        [0, 4, 1, 5],
        'carillon',
        'aucune',
        'sine',
        0.9,
    ),
    'geo-flair': ambiance(96, 59, PENTA, [0, 3, 4, 2], 'alterne', 'douce'),
    courtepointe: ambiance(
        88,
        62,
        DORIEN,
        [0, 6, 3, 4],
        'alterne',
        'douce',
        'triangle',
        0.6,
    ),
    'panique-au-chalet': ambiance(
        80,
        52,
        MINEUR,
        [0, 3, 5, 4],
        'rare',
        'douce',
        'triangle',
        0.7,
    ),
    'magnats-du-quartier': ambiance(
        108,
        58,
        MAJEUR,
        [0, 5, 1, 4],
        'alterne',
        'swing',
    ),
    havre: ambiance(
        90,
        62,
        DORIEN,
        [0, 6, 3, 0],
        'montant',
        'douce',
        'triangle',
        0.6,
    ),
};

const CLE_MUSIQUE = 'adegiz.musique';
const CLE_EFFETS = 'adegiz.effets';
const PAS_PAR_MESURE = 8;
const AVANCE_S = 0.25;
const CADENCE_MS = 60;
const ESPACEMENT_MS = 350;

let contexte: AudioContext | null = null;
let busMusique: GainNode | null = null;
let busEffets: GainNode | null = null;
let piste: string | null = null;
let horloge = 0;
let pas = 0;
let prochain = 0;

function lire(cle: string): boolean {
    try {
        return window.localStorage.getItem(cle) !== 'non';
    } catch {
        return true;
    }
}

function garder(cle: string, active: boolean): void {
    try {
        window.localStorage.setItem(cle, active ? 'oui' : 'non');
    } catch {
        return;
    }
}

let musiqueCoupee = !lire(CLE_MUSIQUE);

function moteur(): AudioContext | null {
    if (contexte) {
        return contexte;
    }
    if (typeof AudioContext === 'undefined') {
        return null;
    }
    contexte = new AudioContext();
    busMusique = contexte.createGain();
    busMusique.gain.value = lire(CLE_MUSIQUE) ? 0.16 : 0;
    busMusique.connect(contexte.destination);
    busEffets = contexte.createGain();
    busEffets.gain.value = lire(CLE_EFFETS) ? 0.5 : 0;
    busEffets.connect(contexte.destination);
    return contexte;
}

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function note(
    bus: GainNode,
    timbre: OscillatorType,
    midi: number,
    debut: number,
    duree: number,
    volume: number,
    attaque = 0.01,
): void {
    const audio = contexte as AudioContext;
    const source = audio.createOscillator();
    const enveloppe = audio.createGain();
    source.type = timbre;
    source.frequency.value = hertz(midi);
    enveloppe.gain.setValueAtTime(0.0001, debut);
    enveloppe.gain.linearRampToValueAtTime(volume, debut + attaque);
    enveloppe.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
    source.connect(enveloppe).connect(bus);
    source.start(debut);
    source.stop(debut + duree + 0.05);
}

function souffle(
    bus: GainNode,
    debut: number,
    duree: number,
    volume: number,
    frequence: number,
): void {
    const audio = contexte as AudioContext;
    const taille = Math.ceil(audio.sampleRate * duree);
    const tampon = audio.createBuffer(1, taille, audio.sampleRate);
    const donnees = tampon.getChannelData(0);
    for (let rang = 0; rang < taille; rang++) {
        donnees[rang] = (Math.random() * 2 - 1) * (1 - rang / taille);
    }
    const source = audio.createBufferSource();
    const filtre = audio.createBiquadFilter();
    const enveloppe = audio.createGain();
    source.buffer = tampon;
    filtre.type = 'bandpass';
    filtre.frequency.value = frequence;
    enveloppe.gain.value = volume;
    source.connect(filtre).connect(enveloppe).connect(bus);
    source.start(debut);
}

function hasard(graine: number): number {
    const x = Math.sin(graine * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
}

function degre(regles: Ambiance, rang: number): number {
    const taille = regles.gamme.length;
    const octave = Math.floor(rang / taille);
    return (
        regles.tonique +
        12 * octave +
        (regles.gamme[((rang % taille) + taille) % taille] as number)
    );
}

function jouerPas(regles: Ambiance, instant: number, rang: number): void {
    const bus = busMusique as GainNode;
    const duree = 60 / regles.tempo / 2;
    const mesure = Math.floor(rang / PAS_PAR_MESURE);
    const temps = rang % PAS_PAR_MESURE;
    const base = regles.accords[mesure % regles.accords.length] as number;
    const accord = [base, base + 2, base + 4];
    const phrase = mesure % 8;
    const tirage = hasard(phrase * 31 + temps * 7 + regles.tonique);

    if (temps === 0) {
        for (const ton of accord) {
            note(
                bus,
                'sine',
                degre(regles, ton),
                instant,
                duree * 8,
                0.12 * regles.nappe,
                duree * 2,
            );
        }
        note(
            bus,
            'triangle',
            degre(regles, base) - 24,
            instant,
            duree * 3,
            0.5,
        );
    }
    if (temps === 4 && regles.perc !== 'aucune') {
        note(
            bus,
            'triangle',
            degre(regles, base + 4) - 24,
            instant,
            duree * 2,
            0.35,
        );
    }

    const mouvements: Record<Motif, number | null> = {
        montant: accord[temps % 3] as number,
        alterne:
            temps % 2 === 0
                ? (accord[(temps / 2) % 3] as number)
                : tirage > 0.55
                  ? (accord[2] as number) + 1 + Math.floor(tirage * 3)
                  : null,
        rare:
            temps === 2 || (temps === 5 && tirage > 0.4)
                ? (accord[Math.floor(tirage * 3)] as number) + 7
                : null,
        carillon:
            temps % 2 === 0 && tirage > 0.25
                ? (accord[Math.floor(tirage * 3)] as number) + 7
                : null,
    };
    const melodie = mouvements[regles.motif];
    if (melodie !== null) {
        note(
            bus,
            regles.timbre,
            degre(regles, melodie) + 12,
            instant +
                (regles.perc === 'swing' && temps % 2 === 1 ? duree / 3 : 0),
            duree * (regles.motif === 'carillon' ? 5 : 1.6),
            0.22 - regles.balance * 0.1,
        );
    }

    if (regles.perc === 'marche' || regles.perc === 'swing') {
        if (temps % 4 === 0) {
            note(bus, 'sine', 36, instant, 0.16, 0.7, 0.004);
        }
        if (temps % 4 === 2) {
            souffle(bus, instant, 0.09, 0.25, 1800);
        }
    }
    if (regles.perc !== 'aucune' && temps % 2 === 1) {
        souffle(bus, instant, 0.04, 0.1, 7000);
    }
}

function avancer(): void {
    const audio = contexte;
    const regles = piste === null ? undefined : AMBIANCES[piste];
    if (!audio || !regles || musiqueCoupee || audio.state !== 'running') {
        return;
    }
    if (prochain < audio.currentTime) {
        prochain = audio.currentTime + 0.05;
    }
    while (prochain < audio.currentTime + AVANCE_S) {
        jouerPas(regles, prochain, pas);
        pas += 1;
        prochain += 60 / regles.tempo / 2;
    }
}

export function musique(nouvelle: string | null): void {
    const choisie =
        nouvelle === null ? null : nouvelle in AMBIANCES ? nouvelle : 'menu';
    if (choisie === piste) {
        return;
    }
    piste = choisie;
    pas = 0;
    prochain = 0;
    window.clearInterval(horloge);
    if (choisie !== null) {
        horloge = window.setInterval(avancer, CADENCE_MS);
    }
}

const PARTITIONS: Record<Effet, (bus: GainNode, t: number) => void> = {
    nav: (bus, t) => {
        note(bus, 'sine', 81, t, 0.06, 0.25, 0.003);
    },
    clic: (bus, t) => {
        note(bus, 'triangle', 72, t, 0.08, 0.5, 0.003);
        note(bus, 'triangle', 79, t + 0.05, 0.12, 0.5, 0.003);
    },
    des: (bus, t) => {
        for (let coup = 0; coup < 6; coup++) {
            souffle(bus, t + coup * 0.07, 0.05, 0.8, 900 + coup * 260);
        }
        note(bus, 'triangle', 60, t + 0.45, 0.12, 0.5, 0.003);
    },
    carte: (bus, t) => {
        souffle(bus, t, 0.09, 0.9, 3200);
        souffle(bus, t + 0.05, 0.05, 0.4, 5200);
    },
    pion: (bus, t) => {
        note(bus, 'sine', 55, t, 0.12, 0.9, 0.002);
        souffle(bus, t, 0.03, 0.4, 1400);
    },
    bulle: (bus, t) => {
        note(bus, 'sine', 76, t, 0.1, 0.5, 0.004);
        note(bus, 'sine', 83, t + 0.06, 0.1, 0.4, 0.004);
    },
    tour: (bus, t) => {
        note(bus, 'triangle', 67, t, 0.14, 0.45, 0.004);
        note(bus, 'triangle', 72, t + 0.1, 0.2, 0.45, 0.004);
    },
    alerte: (bus, t) => {
        note(bus, 'square', 84, t, 0.07, 0.3, 0.002);
    },
    bon: (bus, t) => {
        [72, 76, 79].forEach((ton, rang) => {
            note(bus, 'triangle', ton, t + rang * 0.08, 0.25, 0.5, 0.004);
        });
    },
    victoire: (bus, t) => {
        [60, 64, 67, 72, 76, 79, 84].forEach((ton, rang) => {
            note(bus, 'triangle', ton, t + rang * 0.11, 0.5, 0.6, 0.005);
        });
        [60, 64, 67, 72].forEach((ton) => {
            note(bus, 'sine', ton, t + 0.8, 1.6, 0.35, 0.05);
        });
    },
};

export function effet(nom: Effet): void {
    const audio = moteur();
    if (!audio || !busEffets || audio.state !== 'running') {
        return;
    }
    PARTITIONS[nom](busEffets, audio.currentTime + 0.01);
}

function reveiller(): void {
    const audio = moteur();
    if (
        audio &&
        audio.state === 'suspended' &&
        document.visibilityState === 'visible'
    ) {
        void audio.resume().catch(() => undefined);
    }
}

let videosEnPause: HTMLVideoElement[] = [];

function suivreLaVisibilite(): void {
    if (document.visibilityState === 'visible') {
        void contexte?.resume().catch(() => undefined);
        for (const video of videosEnPause) {
            void video.play().catch(() => undefined);
        }
        videosEnPause = [];
        return;
    }
    void contexte?.suspend().catch(() => undefined);
    videosEnPause = [...document.querySelectorAll('video')].filter(
        (video) => !video.paused,
    );
    for (const video of videosEnPause) {
        video.pause();
    }
}

export function useSon(pisteVoulue: string | null): void {
    useEffect(() => {
        reveiller();
        window.addEventListener('keydown', reveiller);
        window.addEventListener('pointerdown', reveiller);
        document.addEventListener('visibilitychange', suivreLaVisibilite);
        return () => {
            window.removeEventListener('keydown', reveiller);
            window.removeEventListener('pointerdown', reveiller);
            document.removeEventListener(
                'visibilitychange',
                suivreLaVisibilite,
            );
            musique(null);
        };
    }, []);
    useEffect(() => {
        musique(pisteVoulue);
    }, [pisteVoulue]);
}

export function useReglagesDuSon(): {
    musiqueActive: boolean;
    effetsActifs: boolean;
    basculer: (quoi: 'musique' | 'effets') => void;
} {
    const [musiqueActive, setMusique] = useState(lire(CLE_MUSIQUE));
    const [effetsActifs, setEffets] = useState(lire(CLE_EFFETS));
    return {
        musiqueActive,
        effetsActifs,
        basculer: (quoi) => {
            const active = quoi === 'musique' ? !musiqueActive : !effetsActifs;
            garder(quoi === 'musique' ? CLE_MUSIQUE : CLE_EFFETS, active);
            moteur();
            if (quoi === 'musique') {
                setMusique(active);
                musiqueCoupee = !active;
                if (busMusique) {
                    busMusique.gain.value = active ? 0.16 : 0;
                }
            } else {
                setEffets(active);
                if (busEffets) {
                    busEffets.gain.value = active ? 0.5 : 0;
                }
            }
        },
    };
}

const EFFETS_PAR_CATEGORIE: Record<string, Effet> = {
    cartes: 'carte',
    plateaux: 'pion',
    mots: 'bulle',
    ambiance: 'bulle',
};

export function useEffetsDePartie(
    publique: unknown,
    categorie: string,
    resteMs: number | null,
    fini: boolean,
): void {
    const avant = useRef<{ texte: string; des: string } | null>(null);
    const dernier = useRef(0);
    const texte = JSON.stringify(publique);
    const des = JSON.stringify(
        (publique as { des?: unknown; de?: unknown } | null)?.des ??
            (publique as { de?: unknown } | null)?.de ??
            null,
    );

    useEffect(() => {
        const precedent = avant.current;
        const maintenant = Date.now();
        if (
            precedent &&
            precedent.texte !== texte &&
            maintenant - dernier.current < ESPACEMENT_MS
        ) {
            return;
        }
        avant.current = { texte, des };
        if (!precedent || precedent.texte === texte) {
            return;
        }
        dernier.current = maintenant;
        effet(
            precedent.des !== des && des !== 'null' && des !== '0'
                ? 'des'
                : (EFFETS_PAR_CATEGORIE[categorie] ?? 'bulle'),
        );
    }, [texte, des, categorie]);

    useEffect(() => {
        if (fini) {
            effet('victoire');
        }
    }, [fini]);

    const urgent =
        resteMs !== null && resteMs > 0 && resteMs <= 10_000 && !fini;
    useEffect(() => {
        if (!urgent) {
            return undefined;
        }
        const minuterie = window.setInterval(() => {
            effet('alerte');
        }, 1000);
        return () => {
            window.clearInterval(minuterie);
        };
    }, [urgent]);
}

export function useVibrationAMonTour(monTour: boolean): void {
    useEffect(() => {
        if (monTour && 'vibrate' in navigator) {
            navigator.vibrate(60);
        }
    }, [monTour]);
}
