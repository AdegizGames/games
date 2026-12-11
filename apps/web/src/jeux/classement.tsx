import type { Participant } from '../temps-reel';
import { pseudoDe } from './commun';

export function Classement({
    joueurs,
    classement,
    grand,
}: {
    joueurs: Participant[];
    classement: string[];
    grand: boolean;
}) {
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
                </li>
            ))}
        </ol>
    );
}
