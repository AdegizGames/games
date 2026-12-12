import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

const SEUIL = 10;

function lire(cle: string): string[] {
    try {
        const brut: unknown = JSON.parse(
            window.sessionStorage.getItem(cle) ?? '[]',
        );
        return Array.isArray(brut)
            ? brut.filter((id): id is string => typeof id === 'string')
            : [];
    } catch {
        return [];
    }
}

function garder(cle: string, ordre: string[]): void {
    try {
        window.sessionStorage.setItem(cle, JSON.stringify(ordre));
    } catch {
        return;
    }
}

export function ranger<Element extends { id: string }>(
    cartes: Element[],
    ordre: string[],
): Element[] {
    const parId = new Map(cartes.map((carte) => [carte.id, carte]));
    const connues = ordre.flatMap((id) => {
        const carte = parId.get(id);
        parId.delete(id);
        return carte ? [carte] : [];
    });
    return [...connues, ...parId.values()];
}

interface Prise {
    id: string;
    pointeur: number;
    x: number;
    y: number;
    dx: number;
    dy: number;
    actif: boolean;
    cible: string | null;
}

export function MainLibre<Element extends { id: string }>({
    cartes,
    cle,
    classe,
    rendu,
}: {
    cartes: Element[];
    cle: string;
    classe: string;
    rendu: (carte: Element) => ComponentChildren;
}) {
    const stockage = `main-${cle}`;
    const [ordre, setOrdre] = useState(() => lire(stockage));
    const [prise, setPrise] = useState<Prise | null>(null);
    const vientDeGlisser = useRef(false);
    const rangees = ranger(cartes, ordre);
    const empreinte = rangees.map((carte) => carte.id).join(',');

    useEffect(() => {
        garder(stockage, empreinte === '' ? [] : empreinte.split(','));
    }, [stockage, empreinte]);

    const enMain = prise !== null;
    useEffect(() => {
        if (!enMain) {
            return undefined;
        }
        const lacher = () => {
            setPrise(null);
        };
        window.addEventListener('pointerup', lacher);
        window.addEventListener('pointercancel', lacher);
        return () => {
            window.removeEventListener('pointerup', lacher);
            window.removeEventListener('pointercancel', lacher);
        };
    }, [enMain]);

    const sous = (x: number, y: number, sauf: string): string | null => {
        for (const element of document.elementsFromPoint(x, y)) {
            const id = element
                .closest('[data-carte]')
                ?.getAttribute('data-carte');
            if (id && id !== sauf) {
                return id;
            }
        }
        return null;
    };

    const deposer = (tenue: Prise) => {
        const ids = rangees.map((carte) => carte.id);
        const depuis = ids.indexOf(tenue.id);
        const vers = tenue.cible === null ? -1 : ids.indexOf(tenue.cible);
        if (depuis < 0 || vers < 0) {
            return;
        }
        ids.splice(depuis, 1);
        ids.splice(vers, 0, tenue.id);
        setOrdre(ids);
    };

    return (
        <div
            class={`${classe} touch-none select-none`}
            onPointerDown={(evenement) => {
                const id = (evenement.target as HTMLElement)
                    .closest('[data-carte]')
                    ?.getAttribute('data-carte');
                if (id && rangees.length > 1) {
                    setPrise({
                        id,
                        pointeur: evenement.pointerId,
                        x: evenement.clientX,
                        y: evenement.clientY,
                        dx: 0,
                        dy: 0,
                        actif: false,
                        cible: null,
                    });
                }
            }}
            onPointerMove={(evenement) => {
                if (!prise || evenement.pointerId !== prise.pointeur) {
                    return;
                }
                if (
                    evenement.pointerType === 'mouse' &&
                    evenement.buttons === 0
                ) {
                    setPrise(null);
                    return;
                }
                const dx = evenement.clientX - prise.x;
                const dy = evenement.clientY - prise.y;
                const actif = prise.actif || Math.hypot(dx, dy) > SEUIL;
                setPrise({
                    ...prise,
                    dx,
                    dy,
                    actif,
                    cible: actif
                        ? sous(evenement.clientX, evenement.clientY, prise.id)
                        : null,
                });
            }}
            onPointerUp={() => {
                if (prise?.actif) {
                    vientDeGlisser.current = true;
                    window.setTimeout(() => {
                        vientDeGlisser.current = false;
                    }, 0);
                    deposer(prise);
                }
                setPrise(null);
            }}
            onPointerCancel={() => {
                setPrise(null);
            }}
            onClickCapture={(evenement) => {
                if (vientDeGlisser.current) {
                    evenement.stopPropagation();
                    evenement.preventDefault();
                }
            }}
        >
            {rangees.map((carte) => {
                const tenue = prise?.actif === true && prise.id === carte.id;
                return (
                    <div
                        key={carte.id}
                        data-carte={carte.id}
                        class={`flex ${tenue ? 'pointer-events-none relative z-30 opacity-90' : ''} ${prise?.actif === true && prise.cible === carte.id ? 'rounded-lg outline-3 outline-offset-1 outline-bleu' : ''}`}
                        style={
                            tenue
                                ? {
                                      transform: `translate(${String(prise.dx)}px, ${String(prise.dy)}px) scale(1.08)`,
                                  }
                                : {}
                        }
                    >
                        {rendu(carte)}
                    </div>
                );
            })}
        </div>
    );
}
