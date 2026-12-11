import { useEffect, useState } from 'preact/hooks';
import { type Profil, api } from './api';
import { Accueil } from './pages/accueil';
import { Admin } from './pages/admin';
import { Connexion } from './pages/connexion';
import { Inscription } from './pages/inscription';
import { Manette } from './pages/manette';
import { Tele } from './pages/tele';
import { Page } from './ui';

const SUITES_PERMISES = new Set(['/', '/tele', '/manette', '/admin']);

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
    const publique = chemin === '/inscription';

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
                `/connexion?suite=${encodeURIComponent(suite)}`,
            );
            return null;
        }
        return <Connexion suite={suiteDemandee()} />;
    }

    if (chemin === '/connexion') {
        window.location.replace(suiteDemandee());
        return null;
    }
    if (chemin === '/tele') {
        return <Tele />;
    }
    if (chemin === '/manette') {
        return <Manette />;
    }
    if (chemin === '/admin' && session.profil.role === 'admin') {
        return <Admin />;
    }
    return <Accueil profil={session.profil} />;
}
