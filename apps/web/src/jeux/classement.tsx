import type { Participant } from '../temps-reel';
import { pseudoDe } from './commun';

export function Classement({
    joueurs,
    classement,
    grand,
    ensemble = null,
    pointages = null,
}: {
    joueurs: Participant[];
    classement: string[];
    grand: boolean;
    ensemble?: string | null;
    pointages?: { valeurs: Record<string, number>; unite: string } | null;
}) {
    if (ensemble !== null) {
        return (
            <div
                class={`flex flex-col rounded-2xl border-2 border-encre bg-menthe font-semibold ${grand ? 'gap-3 px-8 py-6 text-4xl' : 'gap-1 px-5 py-3 text-lg'}`}
                aria-label="Résultat"
            >
                <p class="font-titre font-extrabold">{ensemble}</p>
                <p class={grand ? 'text-2xl' : 'text-sm'}>
                    {classement.map((id) => pseudoDe(joueurs, id)).join(', ')}
                </p>
            </div>
        );
    }
    return (
        <ol
            class={`flex flex-col ${grand ? 'gap-4 text-4xl' : 'gap-2 text-lg'}`}
            aria-label="Classement"
        >
            {classement.map((id, rang) => (
                <li
                    key={id}
                    class={`flex items-center gap-4 rounded-2xl border-2 border-encre px-5 py-3 font-semibold ${rang === 0 ? 'bg-menthe' : 'bg-surface'}`}
                >
                    <span class="font-titre font-extrabold">{rang + 1}</span>
                    <span class="flex-1 truncate">{pseudoDe(joueurs, id)}</span>
                    {rang === 0 && <span>Victoire</span>}
                    {pointages && (
                        <span class="shrink-0 font-titre font-extrabold">
                            {pointages.valeurs[id]} {pointages.unite}
                        </span>
                    )}
                </li>
            ))}
        </ol>
    );
}
