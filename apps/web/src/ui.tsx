import type { ComponentChildren, InputHTMLAttributes } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export function Page({ children }: { children: ComponentChildren }) {
    return (
        <main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
            {children}
        </main>
    );
}

export function Titre({ children }: { children: ComponentChildren }) {
    return <h1 class="font-titre text-4xl font-extrabold">{children}</h1>;
}

export function Carte({ children }: { children: ComponentChildren }) {
    return (
        <div class="flex flex-col gap-4 rounded-2xl border-2 border-encre bg-surface p-6 shadow-petite">
            {children}
        </div>
    );
}

export function Champ(props: {
    etiquette: string;
    nom: string;
    type: 'text' | 'email' | 'password';
    valeur: string;
    surSaisie: (valeur: string) => void;
    autoComplete: string;
    aide?: string;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
}) {
    const { etiquette, nom, valeur, surSaisie, aide, ...attributs } = props;
    return (
        <label class="flex flex-col gap-1 text-sm font-semibold">
            {etiquette}
            <input
                key={nom}
                class="rounded-lg border-2 border-encre bg-surface px-3 py-2 text-base font-normal text-encre focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bleu"
                name={nom}
                value={valeur}
                {...(attributs as InputHTMLAttributes<HTMLInputElement>)}
                required
                onInput={(evenement) => {
                    surSaisie(evenement.currentTarget.value);
                }}
            />
            {aide && <span class="font-normal text-ardoise">{aide}</span>}
        </label>
    );
}

export function Bouton(props: {
    children: ComponentChildren;
    type?: 'button' | 'submit';
    variante?: 'principal' | 'discret';
    desactive?: boolean;
    surClic?: () => void;
}) {
    const couleurs =
        props.variante === 'discret'
            ? 'bg-surface text-encre'
            : 'bg-bleu text-white';
    return (
        <button
            type={props.type ?? 'button'}
            disabled={props.desactive}
            onClick={props.surClic}
            class={`${couleurs} min-h-11 rounded-xl border-2 border-encre px-4 py-2 font-semibold shadow-autocollant transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-encre disabled:opacity-60`}
        >
            {props.children}
        </button>
    );
}

export function Alerte({ message }: { message: string }) {
    if (!message) {
        return null;
    }
    return (
        <p
            role="alert"
            class="rounded-lg border-2 border-encre bg-peche px-3 py-2 text-sm font-semibold"
        >
            {message}
        </p>
    );
}

const DEJA_PLEIN = '(display-mode: fullscreen), (display-mode: standalone)';

export function PleinEcran() {
    const [plein, setPlein] = useState(document.fullscreenElement !== null);

    useEffect(() => {
        const suivre = () => {
            setPlein(document.fullscreenElement !== null);
        };
        document.addEventListener('fullscreenchange', suivre);
        return () => {
            document.removeEventListener('fullscreenchange', suivre);
        };
    }, []);

    const installe = window.matchMedia(DEJA_PLEIN).matches;
    if (!document.fullscreenEnabled || (installe && !plein)) {
        return null;
    }
    return (
        <button
            type="button"
            class="-mb-3 self-end rounded-full border-2 border-encre bg-surface px-3 py-1 text-xs font-semibold text-encre"
            onClick={() => {
                const bascule = plein
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen({
                          navigationUI: 'hide',
                      });
                bascule.catch(() => undefined);
            }}
        >
            {plein ? 'Quitter le plein écran' : 'Plein écran'}
        </button>
    );
}

export function useEcranAllume(actif: boolean): void {
    useEffect(() => {
        if (!actif || !('wakeLock' in navigator)) {
            return undefined;
        }
        let verrou: WakeLockSentinel | null = null;
        let fini = false;
        const demander = () => {
            if (document.visibilityState !== 'visible') {
                return;
            }
            navigator.wakeLock.request('screen').then(
                (obtenu) => {
                    verrou = obtenu;
                    if (fini) {
                        void obtenu.release();
                    }
                },
                () => undefined,
            );
        };
        demander();
        document.addEventListener('visibilitychange', demander);
        return () => {
            fini = true;
            document.removeEventListener('visibilitychange', demander);
            void verrou?.release();
        };
    }, [actif]);
}
