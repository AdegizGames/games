# AGENTS.md — games

Ce fichier explique aux agents IA (Claude Code, Codex, Copilot, etc.) comment travailler dans ce dépôt.
Lis-le en entier avant toute modification.

## Mission

Plateforme de jeux privée d'Ariane De Guise, publiée sur [games.adegiz.com](https://games.adegiz.com) : le téléviseur affiche l'écran partagé, chaque cellulaire sert de manette et d'écran privé. L'accès se fait sur invitation, avec un compte.

Monorepo TypeScript (Node 22, npm workspaces) :

- `apps/serveur` : serveur Fastify. Il fait autorité sur l'état des parties et sert le client web.
- `apps/web` : client Preact construit avec Vite et Tailwind. Une seule application, deux écrans : `/tele` et `/manette`.

Les jeux reprennent les règles de jeux connus, mais jamais leurs noms, leurs illustrations, leurs textes ni leur identité visuelle.

## Commandes

```bash
nvm use
npm install
npm run build
npm start
```

Pour développer : `npm run dev:serveur` (port 8080) et `npm run dev:web` (Vite) dans deux terminaux.

## Branches et livraison

- `develop` est la branche par défaut. Tout le travail part d'une branche `feature/<sujet>` (ou `fix/<sujet>`) créée depuis `develop`, et revient par une PR vers `develop`.
- Une livraison passe par une PR `develop` → `main`.
- Les versions sont des tags annotés `v<x.y.z>` posés sur `main` : `git tag -a v<x.y.z> -m "<résumé>"`. Ne jamais déplacer un tag existant ; la version suivante reçoit un nouveau tag. Une release GitHub accompagne chaque tag.
- Mineure si une fonctionnalité s'ajoute, correction si seuls des correctifs sont livrés.
- Jamais de push direct ni de force push sur `develop` ou `main`.

Ces règles sont imposées par deux règles de dépôt GitHub (Settings › Rules › Rulesets), sans contournement, même pour l'administratrice :

| Règle de dépôt           | Cible             | Effet                                                                                                                                |
| ------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Branches develop et main | `develop`, `main` | PR obligatoire ; checks `lint-test`, `deploiement` et `image` réussis ; discussions de revue résolues ; ni force push ni suppression |
| Tags de version          | `refs/tags/v*`    | Un tag peut être créé, jamais déplacé ni supprimé                                                                                    |

## Code

- **Aucun commentaire dans le code.** Seules les directives d'outils sont permises (`eslint-disable`, `prettier-ignore`, `@ts-expect-error`, etc.). Les explications vont dans le README, `docs/` ou ce fichier.
- **Couverture à 100 %** sur le code du serveur (`apps/serveur/src`). Aucun test artificiel ni exclusion pour gonfler les métriques.
- Le formatage est vérifié en CI : lancer `npm run format` avant de pousser.
- Fins de ligne LF partout (imposées par `.gitattributes`).
- Noms de variables, de fonctions et de fichiers en français, comme le reste du projet.

## Validation obligatoire avant PR

```bash
npm audit --audit-level=high
npm run format:check
npm run lint
npm run build
npm test
```

Le CI (`.github/workflows/ci.yml`) exécute les mêmes étapes. `npm test` mesure la couverture et échoue sous 100 %. Correctif automatique du formatage : `npm run format`.

Ne jamais déclarer la PR prête si une commande requise échoue.

## Variables et sécurité

- `.env` ne doit jamais être commité.
- Aucun secret dans le dépôt, les journaux de CI ni les commentaires de PR : le dépôt est public.

## Choix délibérés (ne pas « corriger »)

- **Mêmes procédures que le portfolio** (`ariane-de-guise/Portfolio`) : branches, règles de dépôt, CI, image, revue de Claude et Dependabot en sont repris tels quels, adaptés à Node.
- **Un seul client web pour le téléviseur et le cellulaire** : le serveur renvoie `index.html` pour les chemins de `PAGES_CLIENT` (`apps/serveur/src/app.ts`), et le client choisit l'écran d'après le chemin. Ajouter un écran, c'est l'ajouter à `PAGES_CLIENT` et à `apps/web/src/app.tsx`.
- **`main.ts` exclu de la couverture** : ce point d'entrée ne fait que lire l'environnement, démarrer le serveur et brancher les signaux d'arrêt. Sa logique est dans `config.ts` et `demarrer.ts`, couverts à 100 % ; le démarrage réel est vérifié par le job `image`, qui lance le conteneur et interroge `/up`.
- **Pas de tests ni de couverture sur `apps/web` pour l'instant** : le client est validé par ESLint, TypeScript et le build. Les règles des jeux vivront côté serveur et dans des paquets partagés, soumis aux 100 %.
- **Imports relatifs en `.ts` côté serveur** (`rewriteRelativeImportExtensions`) : le même code tourne tel quel avec Node en développement et se compile en `.js` pour l'image.
- **Pas de `@preact/preset-vite`** : sa chaîne de dépendances portait des avis de sécurité. Le JSX est compilé par Vite lui-même (`oxc.jsx` dans `apps/web/vite.config.ts`).
- **Polices servies par le site** : Inter, Bricolage Grotesque et Caveat viennent des paquets `@fontsource-variable/*` et sont copiées dans le build. Aucune requête vers un service de polices.
- **Mêmes couleurs et mêmes ombres que le portfolio** (`apps/web/src/style.css`), avec `peche` en plus pour une quatrième catégorie de jeux. Mode sombre par variables : `.dark` sur `<html>` redéfinit les couleurs ; utiliser `bg-surface`, jamais `bg-white`. L'écran `/tele` est toujours sombre.
- **En-têtes de sécurité dans le serveur, pas dans Nginx** : ils sont livrés avec l'image et testés. CSP stricte, sans `unsafe-inline` : ni script ni style en ligne dans `index.html`. `assetsInlineLimit: 0` empêche Vite de produire des URL `data:`. HSTS seulement en HTTPS.
- **Site non indexé** : `X-Robots-Tag`, balise `robots` et `robots.txt` refusent l'indexation ; la plateforme est privée.
- **`trustProxy: true`** : le conteneur ne publie son port que sur `127.0.0.1` du VPS, donc seul Nginx peut le joindre. Ne jamais publier le port sur toutes les interfaces.
- **Port 8081 sur le VPS** (`deploy/docker-compose.yml`) : le 8080 est pris par le portfolio, hébergé sur la même machine.
- **`X-Forwarded-For $remote_addr` dans Nginx, jamais `$proxy_add_x_forwarded_for`** : avec `trustProxy`, le serveur retiendrait une adresse qu'un visiteur peut forger.
- **Runners GitHub seulement** : aucun runner auto-hébergé, le dépôt est public.
- **Revue automatique par Claude seulement**, et aucune approbation obligatoire dans les règles de dépôt : les checks obligatoires et la revue de Claude en tiennent lieu. `claude-review` n'est pas un check obligatoire.
- **Renommer un job de la CI demande de mettre à jour la règle « Branches develop et main »** : un check obligatoire qui n'existe plus bloque toutes les PR.
- **`CLAUDE.md` renvoie à ce fichier** : une seule source de consignes pour tous les agents.

Image Docker :

- **Node sur Alpine, image de base épinglée par tag et digest** : Dependabot (écosystème `docker`) propose les mises à jour des deux ensemble.
- **Utilisateur `adegiz` (UID 10001), jamais root.** Le nom `games` est déjà pris par un compte système d'Alpine.
- **npm, npx et corepack retirés de l'image finale** : ils ne servent qu'à la construction et ajouteraient leurs propres vulnérabilités à l'analyse.
- **Système de fichiers en lecture seule** (`read_only` dans le Compose, `--read-only` dans la CI) : le serveur n'écrit rien sur disque.
- **Trivy bloque les vulnérabilités critiques seulement**, comme le portfolio.
- **Sortie du scan de secrets jamais affichée** : elle contiendrait le secret trouvé ; seul le nombre est publié.
- **Publication sur GHCR seulement depuis `main` et les tags `v*`** : `sha-<commit>` à chaque push sur `main`, plus `v<x.y.z>` sur un tag. Les PR et `develop` construisent et analysent l'image sans la publier.
- **`sha-<commit>` n'est jamais republié** : si l'alias existe déjà, le job réanalyse son digest et le réutilise.
- **Un tag de version doit viser un commit de `main` et suivre `v<x.y.z>`** : sinon le job `image` échoue avant toute construction.

## Pas encore en place

- **Déploiement continu** : le job `declencher-cd`, le workflow `deploiement.yml` et les scripts du VPS arriveront avec leur propre PR. D'ici là, le job `deploiement` valide seulement le Compose et la configuration Nginx.
- **Comptes, invitations, salles et jeux** : étapes suivantes des fondations.
