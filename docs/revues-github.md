# Revue automatique des PR

Le workflow `.github/workflows/claude-review.yml` publie une revue de Claude en commentaire sur chaque PR, à l'ouverture et à chaque nouveau commit. Comme pour le portfolio, Claude est le seul relecteur automatique.

## Quand la revue est sautée

- **PR `develop` → `main`** : le contenu a déjà été revu dans les PR vers `develop`. La CI tourne quand même.
- **PR de Dependabot** : un workflow lancé par `dependabot[bot]` ne reçoit pas les secrets d'Actions. Ces PR restent validées par la CI. Ne pas copier le jeton de revue dans les secrets Dependabot pour réactiver la revue.
- **PR venant d'un fork** : le dépôt est public, et une PR de fork ne reçoit ni secret ni droit d'écriture. Seules les branches du dépôt sont revues.

Un nouveau commit sur la même PR annule la revue en cours et en lance une nouvelle.

## Secret

- `CLAUDE_CODE_OAUTH_TOKEN` : secret du dépôt (Settings › Secrets and variables › Actions), créé avec `claude setup-token`. Sans lui, l'étape échoue avec un message explicite et le job signale une revue absente.
- `GITHUB_TOKEN` : fourni par GitHub, avec `pull-requests: write`, pour publier le commentaire.

## Isolation

- Claude n'a accès qu'à `Read`, `Grep` et `Glob` ; `Bash`, l'écriture de fichiers et le web lui sont refusés. Il lit le dépôt pour le contexte, mais ne peut rien exécuter.
- Le jeton GitHub n'est présent que dans l'étape de publication, jamais dans l'environnement de Claude. Le checkout ne conserve pas d'identifiants (`persist-credentials: false`).
- Le jeton `CLAUDE_CODE_OAUTH_TOKEN` est, lui, dans l’environnement de Claude : il en a besoin pour fonctionner. Une PR qui pousserait Claude à le lire et à le recopier dans sa revue doit venir d’une branche du dépôt, donc de quelqu’un qui a déjà le droit d’écriture. Limite connue, la même que dans le portfolio ; si le dépôt accueille d’autres contributeurs, restreindre `Read` ou filtrer la sortie avant publication.
- Le prompt traite le diff et le contenu du dépôt comme des données, jamais comme des instructions. Cette consigne ne remplace pas l'isolation ci-dessus.

Un dépôt public reçoit des PR dont le contenu n’est pas fiable : ces restrictions ne se relâchent pas.

## Échec de la revue

L'étape de revue est informative (`continue-on-error: true`) : son échec n'empêche pas la fusion, mais laisse un avertissement « Revue Claude non publiée » dans le résumé du run. Relancer le job depuis Actions après avoir corrigé la cause (jeton expiré ou absent, quota atteint).

## Contenu des revues

Le diff soumis à Claude exclut les listes de mots (`apps/serveur/donnees/*.txt`), les photos de Géo-Flair (`apps/web/public/geo/*.jpg`) et le tracé de la carte du monde (`apps/web/src/jeux/monde.ts`) : ce sont des fichiers générés, trop volumineux pour une revue. Leur provenance se vérifie en relançant la commande qui les produit. `package-lock.json` reste dans le diff.

Les problèmes sont classés Critique (P0), Élevé (P1), Moyen (P2) ou Faible (P3), avec fichier, ligne, scénario déclencheur et impact. Les catégories vides et les préférences cosmétiques sont omises. La revue s'appuie sur `AGENTS.md`, le README et `docs/`, et ne signale pas les choix délibérés comme des défauts. Les tests ne sont pas exécutés par la revue : leurs résultats sont dans la CI du même commit.

## Mettre à jour

L'action de checkout et de Node sont épinglées par SHA, et Claude Code par version exacte. Pour les mettre à jour, vérifier le tag dans leur dépôt officiel et la version du paquet npm, puis vérifier que les options `--allowedTools` et `--disallowedTools` existent toujours (`claude --help`).
