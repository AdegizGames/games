import { useMemo } from 'preact/hooks';
import qrcode from 'qrcode-generator';

const MARGE = 2;

export function CodeQr({
    texte,
    etiquette,
}: {
    texte: string;
    etiquette: string;
}) {
    const { cote, trace } = useMemo(() => {
        const code = qrcode(0, 'M');
        code.addData(texte);
        code.make();
        const modules = code.getModuleCount();
        let chemin = '';
        for (let rangee = 0; rangee < modules; rangee++) {
            for (let colonne = 0; colonne < modules; colonne++) {
                if (code.isDark(rangee, colonne)) {
                    chemin += `M${String(colonne + MARGE)} ${String(rangee + MARGE)}h1v1h-1z`;
                }
            }
        }
        return { cote: modules + MARGE * 2, trace: chemin };
    }, [texte]);
    return (
        <svg
            role="img"
            aria-label={etiquette}
            viewBox={`0 0 ${String(cote)} ${String(cote)}`}
            class="h-full w-full rounded-xl border-2 border-encre bg-white shadow-petite"
            shape-rendering="crispEdges"
        >
            <path d={trace} fill="#0f2240" />
        </svg>
    );
}
