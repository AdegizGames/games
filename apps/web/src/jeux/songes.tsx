import type { ComponentChildren } from 'preact';

interface Palette {
    haut: string;
    bas: string;
    sol: string;
    ombre: string;
    vif: string;
    clair: string;
}

const PALETTES: Palette[] = [
    {
        haut: '#1b1f4b',
        bas: '#6d4fa3',
        sol: '#2c2a5e',
        ombre: '#14153a',
        vif: '#ffd166',
        clair: '#fdf3d0',
    },
    {
        haut: '#ff9a76',
        bas: '#ffd9a0',
        sol: '#c8553d',
        ombre: '#6b2d2a',
        vif: '#2a6f97',
        clair: '#fff6e5',
    },
    {
        haut: '#0b3954',
        bas: '#7fd1c7',
        sol: '#087e8b',
        ombre: '#062a3c',
        vif: '#ff5a5f',
        clair: '#f4fffd',
    },
    {
        haut: '#2d1e2f',
        bas: '#e36588',
        sol: '#5c2a4d',
        ombre: '#1b0f1e',
        vif: '#9ad1d4',
        clair: '#ffe9f0',
    },
    {
        haut: '#a8e0ff',
        bas: '#f9f7d9',
        sol: '#7fb069',
        ombre: '#3d5a3a',
        vif: '#e4572e',
        clair: '#ffffff',
    },
    {
        haut: '#3a0ca3',
        bas: '#f72585',
        sol: '#240046',
        ombre: '#10002b',
        vif: '#4cc9f0',
        clair: '#fde2ff',
    },
    {
        haut: '#f4d35e',
        bas: '#faf0ca',
        sol: '#ee964b',
        ombre: '#8a4f2b',
        vif: '#0d3b66',
        clair: '#fffdf2',
    },
    {
        haut: '#102542',
        bas: '#3e7cb1',
        sol: '#1b4965',
        ombre: '#0a1628',
        vif: '#f87060',
        clair: '#dbe9f4',
    },
];

function hasard(graine: number): () => number {
    let etat = (graine * 7919 + 104729) >>> 0;
    return () => {
        etat = (etat + 0x6d2b79f5) >>> 0;
        let melange = Math.imul(etat ^ (etat >>> 15), 1 | etat);
        melange =
            (melange + Math.imul(melange ^ (melange >>> 7), 61 | melange)) ^
            melange;
        return ((melange ^ (melange >>> 14)) >>> 0) / 4294967296;
    };
}

type Motif = (palette: Palette) => ComponentChildren;

const MOTIFS: Motif[] = [
    (p) => (
        <>
            <path
                d="M-9 20 L-22 34 L22 34 L9 20 Z"
                fill={p.vif}
                opacity="0.35"
            />
            <rect
                x="-11"
                y="-20"
                width="22"
                height="40"
                rx="2"
                fill={p.ombre}
            />
            <rect x="-8" y="-17" width="16" height="37" fill={p.vif} />
            <circle cx="5" cy="3" r="1.4" fill={p.ombre} />
        </>
    ),
    (p) => (
        <path
            d="M-20 20 L-20 12 L-12 12 L-12 4 L-4 4 L-4 -4 L4 -4 L4 -12 L12 -12 L12 -20 L20 -20 L20 20 Z"
            fill={p.clair}
            stroke={p.ombre}
            stroke-width="1.5"
        />
    ),
    (p) => (
        <g fill="none" stroke={p.vif} stroke-width="4" stroke-linecap="round">
            <circle cx="0" cy="-12" r="8" />
            <path d="M0 -4 L0 20 M0 12 L8 12 M0 19 L6 19" />
        </g>
    ),
    (p) => (
        <>
            <ellipse cx="-2" cy="0" rx="16" ry="9" fill={p.vif} />
            <path d="M12 0 L24 -9 L24 9 Z" fill={p.vif} />
            <circle cx="-10" cy="-2" r="2" fill={p.clair} />
            <path d="M-4 -9 L2 -16 L6 -8 Z" fill={p.ombre} />
        </>
    ),
    (p) => (
        <>
            <path d="M-3 20 L-2 -2 L2 -2 L3 20 Z" fill={p.ombre} />
            <circle cx="-8" cy="-6" r="10" fill={p.vif} />
            <circle cx="8" cy="-8" r="11" fill={p.vif} opacity="0.85" />
            <circle cx="0" cy="-16" r="9" fill={p.clair} opacity="0.9" />
        </>
    ),
    (p) => (
        <g fill="none" stroke={p.clair} stroke-width="1.6">
            <path d="M-14 20 L-14 -4 A14 14 0 0 1 14 -4 L14 20 Z" />
            <path d="M-7 20 L-7 -14 M0 20 L0 -18 M7 20 L7 -14" />
            <circle cx="0" cy="-21" r="2.5" />
            <circle cx="0" cy="6" r="3.5" fill={p.vif} stroke="none" />
        </g>
    ),
    (p) => (
        <>
            <circle
                cx="0"
                cy="0"
                r="18"
                fill={p.clair}
                stroke={p.ombre}
                stroke-width="2.5"
            />
            <path
                d="M0 0 L0 -12 M0 0 L8 5"
                stroke={p.ombre}
                stroke-width="2.5"
                stroke-linecap="round"
            />
            <path
                d="M-6 17 Q-2 30 3 18"
                fill={p.clair}
                stroke={p.ombre}
                stroke-width="1.5"
            />
        </>
    ),
    (p) => (
        <>
            <path d="M-20 8 L20 8 L14 18 L-14 18 Z" fill={p.ombre} />
            <path d="M0 8 L0 -20" stroke={p.ombre} stroke-width="1.5" />
            <path d="M2 -18 L16 4 L2 4 Z" fill={p.clair} />
            <path d="M-2 -12 L-13 4 L-2 4 Z" fill={p.vif} />
        </>
    ),
    (p) => (
        <g stroke={p.clair} stroke-width="2.2" stroke-linecap="round">
            <path d="M-7 22 L-4 -22 M7 22 L4 -22" />
            <path d="M-6.5 14 L6.5 14 M-6 5 L6 5 M-5.4 -4 L5.4 -4 M-4.8 -13 L4.8 -13" />
        </g>
    ),
    (p) => (
        <>
            <path
                d="M-8 20 L-8 10 M8 20 L8 10"
                stroke={p.ombre}
                stroke-width="2"
            />
            <rect x="-13" y="-6" width="26" height="17" fill={p.clair} />
            <path d="M-17 -6 L0 -20 L17 -6 Z" fill={p.ombre} />
            <rect x="-4" y="-1" width="8" height="8" fill={p.vif} />
        </>
    ),
    (p) => (
        <>
            <path
                d="M-20 0 A20 18 0 0 1 20 0 Q13 -5 7 0 Q0 -5 -7 0 Q-13 -5 -20 0 Z"
                fill={p.vif}
            />
            <path
                d="M0 -2 L0 16 Q0 21 -5 20"
                fill="none"
                stroke={p.ombre}
                stroke-width="2"
            />
        </>
    ),
    (p) => (
        <>
            <ellipse cx="0" cy="6" rx="15" ry="12" fill={p.clair} />
            <path
                d="M14 3 Q24 0 23 -8"
                fill="none"
                stroke={p.clair}
                stroke-width="4"
            />
            <path
                d="M-15 2 A7 7 0 0 0 -15 14"
                fill="none"
                stroke={p.clair}
                stroke-width="3"
            />
            <rect x="-6" y="-9" width="12" height="4" rx="2" fill={p.ombre} />
            <circle cx="24" cy="-13" r="1.6" fill={p.vif} />
            <circle cx="20" cy="-18" r="1.2" fill={p.vif} />
        </>
    ),
    (p) => (
        <>
            <path d="M6 -14 L40 -22 L40 -6 Z" fill={p.vif} opacity="0.4" />
            <path d="M-7 22 L-4 -12 L4 -12 L7 22 Z" fill={p.clair} />
            <path d="M-5.5 6 L5.5 6 L5 -2 L-5 -2 Z" fill={p.vif} />
            <rect x="-6" y="-19" width="12" height="7" fill={p.ombre} />
            <path d="M-7 -19 L0 -25 L7 -19 Z" fill={p.ombre} />
        </>
    ),
    (p) => (
        <>
            <path
                d="M-22 4 Q-18 -14 4 -12 Q22 -10 22 4 Q8 16 -10 12 Z"
                fill={p.ombre}
            />
            <path d="M-22 4 L-30 -4 L-28 8 Z" fill={p.ombre} />
            <circle cx="12" cy="-2" r="1.6" fill={p.clair} />
            <path
                d="M0 -13 Q-4 -24 -9 -22 M0 -13 Q4 -24 9 -22"
                fill="none"
                stroke={p.clair}
                stroke-width="1.5"
            />
        </>
    ),
    (p) => (
        <>
            <circle cx="0" cy="-8" r="14" fill={p.vif} />
            <path
                d="M-8 4 L-4 14 M8 4 L4 14"
                stroke={p.ombre}
                stroke-width="1"
            />
            <rect x="-5" y="14" width="10" height="7" rx="1" fill={p.ombre} />
            <path d="M-14 -8 A14 14 0 0 0 14 -8" fill={p.clair} opacity="0.5" />
        </>
    ),
    (p) => (
        <>
            <path
                d="M-22 0 Q0 -18 22 0 Q0 18 -22 0 Z"
                fill={p.clair}
                stroke={p.ombre}
                stroke-width="1.5"
            />
            <circle cx="0" cy="0" r="8" fill={p.vif} />
            <circle cx="0" cy="0" r="3.5" fill={p.ombre} />
        </>
    ),
];

function Sol({ genre, palette }: { genre: number; palette: Palette }) {
    if (genre === 0) {
        return (
            <>
                <path
                    d="M0 108 Q30 88 55 104 T100 98 L100 150 L0 150 Z"
                    fill={palette.sol}
                />
                <path
                    d="M0 124 Q35 108 60 122 T100 116 L100 150 L0 150 Z"
                    fill={palette.ombre}
                />
            </>
        );
    }
    if (genre === 1) {
        return (
            <>
                <rect
                    x="0"
                    y="106"
                    width="100"
                    height="44"
                    fill={palette.sol}
                />
                <path
                    d="M0 114 Q10 110 20 114 T40 114 T60 114 T80 114 T100 114 M0 128 Q10 124 20 128 T40 128 T60 128 T80 128 T100 128"
                    fill="none"
                    stroke={palette.clair}
                    stroke-width="1"
                    opacity="0.6"
                />
            </>
        );
    }
    if (genre === 2) {
        return (
            <>
                <path
                    d="M0 104 L100 104 L100 150 L0 150 Z"
                    fill={palette.sol}
                />
                <path
                    d="M50 104 L-30 150 M50 104 L10 150 M50 104 L50 150 M50 104 L90 150 M50 104 L130 150 M0 114 L100 114 M0 128 L100 128"
                    stroke={palette.ombre}
                    stroke-width="1"
                />
            </>
        );
    }
    return (
        <>
            <ellipse
                cx="20"
                cy="126"
                rx="34"
                ry="14"
                fill={palette.clair}
                opacity="0.9"
            />
            <ellipse
                cx="68"
                cy="132"
                rx="40"
                ry="16"
                fill={palette.clair}
                opacity="0.8"
            />
            <ellipse cx="50" cy="146" rx="70" ry="14" fill={palette.clair} />
        </>
    );
}

export function Songe({ image }: { image: number }) {
    const tirage = hasard(image);
    const palette = PALETTES[Math.floor(tirage() * PALETTES.length)] as Palette;
    const sol = Math.floor(tirage() * 4);
    const astre = Math.floor(tirage() * 3);
    const astreX = 18 + tirage() * 64;
    const astreY = 16 + tirage() * 24;
    const principal = image % MOTIFS.length;
    const second =
        (principal + 1 + Math.floor(tirage() * (MOTIFS.length - 1))) %
        MOTIFS.length;
    const principalX = 34 + tirage() * 32;
    const echelle = 1.5 + tirage() * 0.7;
    const secondX = principalX > 50 ? 14 + tirage() * 16 : 70 + tirage() * 16;
    const secondY = 52 + tirage() * 60;
    const inclinaison = (tirage() - 0.5) * 30;
    const etoiles = Array.from(
        { length: 6 + Math.floor(tirage() * 10) },
        () => [tirage() * 100, tirage() * 80, 0.4 + tirage() * 0.9],
    );
    const degrade = `songe-${String(image)}`;
    return (
        <svg
            viewBox="0 0 100 150"
            class="h-full w-full"
            role="img"
            aria-label={`Image ${String(image + 1)}`}
        >
            <defs>
                <linearGradient id={degrade} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color={palette.haut} />
                    <stop offset="1" stop-color={palette.bas} />
                </linearGradient>
            </defs>
            <rect width="100" height="150" fill={`url(#${degrade})`} />
            {etoiles.map(([x, y, rayon], rang) => (
                <circle
                    key={rang}
                    cx={x}
                    cy={y}
                    r={rayon}
                    fill={palette.clair}
                    opacity="0.8"
                />
            ))}
            {astre === 0 && (
                <circle cx={astreX} cy={astreY} r="11" fill={palette.clair} />
            )}
            {astre === 1 && (
                <path
                    d={`M${String(astreX)} ${String(astreY - 11)} a11 11 0 1 0 8 19 a9 9 0 1 1 -8 -19`}
                    fill={palette.clair}
                />
            )}
            {astre === 2 && (
                <>
                    <circle cx={astreX} cy={astreY} r="8" fill={palette.vif} />
                    <ellipse
                        cx={astreX}
                        cy={astreY}
                        rx="15"
                        ry="4"
                        fill="none"
                        stroke={palette.clair}
                        stroke-width="1.5"
                    />
                </>
            )}
            <Sol genre={sol} palette={palette} />
            <g
                transform={`translate(${String(secondX)} ${String(secondY)}) rotate(${String(inclinaison)}) scale(0.7)`}
                opacity="0.9"
            >
                {MOTIFS[second]?.(palette)}
            </g>
            <g
                transform={`translate(${String(principalX)} 84) scale(${String(echelle)})`}
            >
                {MOTIFS[principal]?.(palette)}
            </g>
        </svg>
    );
}
