import { Accueil } from './pages/accueil';
import { Manette } from './pages/manette';
import { Tele } from './pages/tele';

export function App({ chemin }: { chemin: string }) {
    if (chemin === '/tele') {
        return <Tele />;
    }
    if (chemin === '/manette') {
        return <Manette />;
    }
    return <Accueil />;
}
