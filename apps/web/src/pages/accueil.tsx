const ECRANS = [
    {
        href: '/tele',
        nom: 'Téléviseur',
        detail: "L'écran partagé, pour tout le salon.",
        couleur: 'bg-azur',
    },
    {
        href: '/manette',
        nom: 'Cellulaire',
        detail: 'Ta manette et ton écran privé.',
        couleur: 'bg-menthe',
    },
];

export function Accueil() {
    return (
        <main class="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-8 p-6">
            <header class="flex flex-col gap-2">
                <h1 class="font-titre text-5xl font-extrabold">Adegiz Games</h1>
                <p class="font-main text-3xl text-ardoise">
                    les jeux arrivent bientôt
                </p>
            </header>
            <nav class="grid gap-6 sm:grid-cols-2" aria-label="Écrans">
                {ECRANS.map((ecran) => (
                    <a
                        key={ecran.href}
                        href={ecran.href}
                        class="group flex flex-col gap-2 rounded-2xl border-2 border-encre bg-surface p-6 text-encre no-underline shadow-petite transition hover:-translate-y-1 hover:shadow-carte focus-visible:-translate-y-1 focus-visible:shadow-carte focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-encre"
                    >
                        <span
                            class={`${ecran.couleur} self-start rounded-md px-2.5 py-0.5 text-xs font-semibold`}
                        >
                            Écran
                        </span>
                        <span class="font-titre text-2xl font-extrabold">
                            {ecran.nom}
                        </span>
                        <span class="text-sm text-ardoise">{ecran.detail}</span>
                    </a>
                ))}
            </nav>
        </main>
    );
}
