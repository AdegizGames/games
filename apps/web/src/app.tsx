import { useEffect, useState } from 'preact/hooks';
import { type Profil, api } from './api';
import { Accueil } from './pages/accueil';
import { Admin } from './pages/admin';
import { Connexion } from './pages/connexion';
import { Inscription } from './pages/inscription';
import { Jumeler } from './pages/jumeler';
import { Manette } from './pages/manette';
import { Tele } from './pages/tele';
import { Page, PleinEcran } from './ui';

const SUITES_PERMISES = new Set(['/', '/manette', '/admin', '/jumeler']);

type Session =
    | { statut: 'chargement' }
    | { statut: 'anonyme' }
    | { statut: 'connecte'; profil: Profil };

function suiteDemandee(): string {
    const suite = new URLSearchParams(window.location.search).get('suite');
    return suite !== null && SUITES_PERMISES.has(suite) ? suite : '/';
}

export function App({ chemin }: { chemin: string }) {
    const [session, setSession] = useState<Session>({ statut: 'chargement' });
    const publique = chemin === '/inscription' || chemin === '/tele';

    useEffect(() => {
        if (publique) {
            return;
        }
        api.moi().then(
            (profil) => {
                setSession({ statut: 'connecte', profil });
            },
            () => {
                setSession({ statut: 'anonyme' });
            },
        );
    }, [publique]);

    if (chemin === '/tele') {
        return (
            <>
                <Tele />
                <PleinEcran forme="coin" />
            </>
        );
    }
    if (publique) {
        return <Inscription jeton={window.location.hash.slice(1)} />;
    }

    if (session.statut === 'chargement') {
        return (
            <Page>
                <p class="text-ardoise">Chargement…</p>
            </Page>
        );
    }

    if (session.statut === 'anonyme') {
        if (chemin !== '/connexion') {
            const suite = SUITES_PERMISES.has(chemin) ? chemin : '/';
            window.location.replace(
                `/connexion?suite=${encodeURIComponent(suite)}${window.location.hash}`,
            );
            return null;
        }
        return <Connexion suite={suiteDemandee() + window.location.hash} />;
    }

    if (chemin === '/connexion') {
        window.location.replace(suiteDemandee() + window.location.hash);
        return null;
    }
    if (chemin === '/manette') {
        return <Manette profil={session.profil} />;
    }
    if (chemin === '/jumeler' && session.profil.appareil === 'personnel') {
        return <Jumeler />;
    }
    if (
        chemin === '/admin' &&
        session.profil.role === 'admin' &&
        session.profil.appareil === 'personnel'
    ) {
        return <Admin />;
    }
    return <Accueil profil={session.profil} />;
}
