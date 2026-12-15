# AGENTS.md — games

Ce fichier explique aux agents IA (Claude Code, Codex, Copilot, etc.) comment travailler dans ce dépôt.
Lis-le en entier avant toute modification.

## Mission

Plateforme de jeux privée d'Ariane De Guise, publiée sur [games.adegiz.com](https://games.adegiz.com) : le téléviseur affiche l'écran partagé, chaque cellulaire sert de manette et d'écran privé. L'accès se fait sur invitation, avec un compte.

Monorepo TypeScript (Node 22, npm workspaces) :

- `apps/serveur` : serveur Fastify et PostgreSQL. Il gère les comptes, fait autorité sur l'état des parties et sert le client web.
- `apps/android` : coquilles Android (cellulaire et Fire TV), de simples WebView sur le site. Voir `docs/android.md`.
- `apps/web` : client Preact construit avec Vite et Tailwind. Une seule application, deux écrans : `/tele` et `/manette`, reliés au serveur par WebSocket.

Les jeux reprennent les règles de jeux connus, mais jamais leurs noms, leurs illustrations, leurs textes ni leur identité visuelle.

## Commandes

```bash
nvm use
npm install
docker run -d --name games-bd-essais -e POSTGRES_USER=games -e POSTGRES_PASSWORD=games -e POSTGRES_DB=games -p 127.0.0.1:54329:5432 postgres:18-alpine
export DATABASE_URL=postgres://games:games@127.0.0.1:54329/games
npm run build
npm start
```

Pour développer : `npm run dev:serveur` (port 8080) et `npm run dev:web` (Vite) dans deux terminaux. Le premier compte se crée avec le lien que donne `npm run cli --workspace @adegiz-games/serveur -- inviter-admin` (voir `docs/comptes.md`).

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
- **Couverture à 100 %** sur le code du serveur (`apps/serveur/src`), règles des jeux comprises. Aucun test artificiel ni exclusion pour gonfler les métriques.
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

Le CI (`.github/workflows/ci.yml`) exécute les mêmes étapes. `npm test` mesure la couverture et échoue sous 100 %. Les tests ont besoin d'un PostgreSQL : par défaut celui de la section Commandes (port 54329), sinon celui de `DATABASE_URL_ESSAIS`. Correctif automatique du formatage : `npm run format`.

Ne jamais déclarer la PR prête si une commande requise échoue.

## Variables et sécurité

- `.env` ne doit jamais être commité.
- Aucun secret dans le dépôt, les journaux de CI ni les commentaires de PR : le dépôt est public.

## Choix délibérés (ne pas « corriger »)

- **Mêmes procédures que le portfolio** (`ariane-de-guise/Portfolio`) : branches, règles de dépôt, CI, image, revue de Claude et Dependabot en sont repris tels quels, adaptés à Node.
- **Un seul client web pour le téléviseur et le cellulaire** : le serveur renvoie `index.html` pour les chemins de `PAGES_CLIENT` (`apps/serveur/src/app.ts`), et le client choisit l'écran d'après le chemin. Ajouter un écran, c'est l'ajouter à `PAGES_CLIENT` et à `apps/web/src/app.tsx`.
- **`main.ts` et `cli.ts` exclus de la couverture** : ces points d'entrée ne font que lire l'environnement et appeler `demarrer.ts` ou `commande.ts`, couverts à 100 %. Le job `image` lance le conteneur, interroge `/up` et exécute `cli.js inviter-admin`. `src/essais/` contient les aides des tests, exclues elles aussi.
- **Comptes, sessions et invitations** : tout est décrit dans `docs/comptes.md` (aucune inscription publique, jetons gardés sous forme d'empreinte, limite de tentatives en mémoire, contrôle de l'en-tête `Origin`). Ne pas ajouter de champ au compte : pseudo, courriel et mot de passe, à la demande d'Ariane.
- **Téléviseur, salles et WebSocket** : tout est décrit dans `docs/salles.md`. Les salles sont en mémoire ; le téléviseur est un participant distinct du compte qui l'a jumelé ; une session de téléviseur n'a aucun droit d'administration ; l'origine du WebSocket est contrôlée. Chaque joueur choisit un pseudo de partie, celui du compte par défaut, à la demande d'Ariane.
- **Le jeu se choisit au téléviseur, à la télécommande** (`docs/salles.md`), à la demande d'Ariane : catalogue en rangées, fiche avec image, vidéo et description, favoris par compte. Le cellulaire ne lance pas de partie. Les images et vidéos de `apps/web/public/jeux/` (environ 11 Mo) sont des captures de parties simulées et, pour les `<jeu>-regles.webm`, un diaporama des règles détaillées de `apps/web/src/jeux/regles.ts` ; ne pas y mettre d'image venue d'ailleurs.
- **Tests du WebSocket sur un serveur réellement à l'écoute** (`temps-reel.test.ts`), avec le client `ws` : `injectWS` ne transmet pas la fermeture du client au serveur.
- **Jeux** : contrat, déroulement d'une partie et règles de chaque jeu dans `docs/jeux.md`. Les règles vivent dans `apps/serveur/src/jeux/`, en fonctions pures, et le hasard passe par `alea`. Les écrans d'un jeu sont dans `apps/web/src/jeux/`. Pas de paquet partagé entre le serveur et le client : le client ne reçoit que des vues en JSON, qu'il type de son côté.
- **Arbitre des jeux de mots** (`docs/jeux.md`) : Claude Sonnet 5.5 par le SDK `@anthropic-ai/sdk`, à la demande d'Ariane ; ne pas changer de modèle. La clé est facultative : sans elle, ou si l'API échoue, le jeu se replie sur le vote des joueurs. Les tests n'appellent jamais l'API : ils donnent au SDK un faux `fetch`.
- **Dictionnaire tiré de Lexique 3.83** (`apps/serveur/donnees/`, CC BY-SA 4.0) : deux fichiers texte générés par `outils/dictionnaire.mjs` et versionnés, lus une fois au démarrage, puis débarrassés des mots étrangers, noms propres et insultes par `outils/trier-dictionnaire.mjs` (liste dans `exclus.txt`), à la demande d'Ariane. Ne pas les modifier à la main ; ne pas les remplacer par une liste dont la licence interdit la rediffusion.
- **Photos de Géo-Flair versionnées** (`apps/web/public/geo/`, environ 6 Mo) : licences libres seulement, crédits obligatoires (`docs/credits-photos.md`, `lieux.ts`, affichage en jeu). Ne rien mettre dans `apps/web/public/geo/` qui relie une photo à son lieu : tout ce dossier est servi par le site. Ne jamais ajouter une photo sans auteur ni licence vérifiés ; ne pas charger d'image depuis un autre site, la CSP l'interdit.
- **Musique d'ambiance : de vrais morceaux de piano versionnés** (`apps/web/public/musique/`, environ 36 Mo), à la demande d'Ariane : rien de généré, ni par le navigateur ni par une IA. Licences CC BY, CC0 ou domaine public seulement, crédits obligatoires (`docs/credits-musique.md`, `MUSIQUES` dans `son.ts`, fiche de chaque jeu). Ne pas revenir à une musique fabriquée par Web Audio ; les effets sonores, eux, le restent. Ne pas charger de musique depuis un autre site, la CSP l'interdit.
- **Coquilles Android sans logique** (`docs/android.md`) : une WebView limitée à `games.adegiz.com`, deux variantes d'un même code, pas de Capacitor ni de wrapper Gradle. Le job `android` n'est pas un check obligatoire. La clé de signature vit hors du dépôt et dans l'environnement GitHub `signature`, réservé aux tags `v*`.
- **`dotfiles: 'allow'` pour les fichiers statiques** : Android lit `/.well-known/assetlinks.json` ; le build du client ne contient aucun autre fichier caché.
- **Aucun courriel envoyé** : le courriel n'est donc pas vérifié, et il n'y a pas de « mot de passe oublié ». Une administratrice règle ces cas à la main.
- **Tests sur un vrai PostgreSQL, un schéma par fichier de tests** (`src/essais/bd.ts`) : les fichiers tournent en parallèle sans se gêner, et le schéma est supprimé à la fin.
- **Migrations SQL maison** (`src/bd.ts`) : quelques lignes suffisent pour un seul processus ; pas d'ORM ni d'outil de migration.
- **Pas de paramètres de classe ni d'`enum` TypeScript côté serveur** : Node exécute le code en retirant seulement les types, et ces deux syntaxes demandent une vraie compilation.
- **`/up` interroge la base** : un conteneur dont la base ne répond pas est déclaré malade.
- **Pas de tests ni de couverture sur `apps/web` pour l'instant** : le client est validé par ESLint, TypeScript et le build. Les règles des jeux vivront côté serveur et dans des paquets partagés, soumis aux 100 %.
- **Imports relatifs en `.ts` côté serveur** (`rewriteRelativeImportExtensions`) : le même code tourne tel quel avec Node en développement et se compile en `.js` pour l'image.
- **Pas de `@preact/preset-vite`** : sa chaîne de dépendances portait des avis de sécurité. Le JSX est compilé par Vite lui-même (`oxc.jsx` dans `apps/web/vite.config.ts`).
- **Polices servies par le site** : Inter, Bricolage Grotesque et Caveat viennent des paquets `@fontsource-variable/*` et sont copiées dans le build. Aucune requête vers un service de polices.
- **Mêmes couleurs et mêmes ombres que le portfolio** (`apps/web/src/style.css`), avec `peche` en plus pour une quatrième catégorie de jeux. Mode sombre par variables : `.dark` sur `<html>` redéfinit les couleurs ; utiliser `bg-surface`, jamais `bg-white`. L'écran `/tele` est toujours sombre, et sa taille de police suit la largeur de l'écran, ou sa hauteur quand la fenêtre est plus basse que le 16:9 (`.tele` dans `style.css`) : tout ce qui est en `rem` y garde les mêmes proportions sur un téléviseur 720p, 1080p ou 4K, comme dans une fenêtre d'ordinateur. Les autres pages grossissent leur texte sur un grand écran (125 % puis 150 %), pour ne pas rester à la taille d'un cellulaire. Sur `/tele`, ne pas utiliser de tailles en pixels.
- **Street View dans Géo-Flair** (`docs/jeux.md`), à la demande d'Ariane : API Maps JavaScript de Google, chargée seulement pendant ce jeu, avec la clé `GOOGLE_MAPS_CLE` (facultative ; sans elle, le jeu garde ses photos). La clé est servie aux seuls comptes connectés par `GET /api/cartes` ; elle finit quand même dans le navigateur, c'est sa restriction au domaine, côté Google, qui la protège. Quand la clé est définie, les pages `/tele` et `/manette`, et elles seules, reçoivent une politique de sécurité élargie à Google (`CSP_CARTES`), avec `style-src 'unsafe-inline'` que l'API exige ; toutes les autres pages gardent la politique stricte. Chaque panorama affiché est facturé par Google à Ariane au-delà de son quota gratuit.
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
- **PostgreSQL dans le même Compose, sans port publié** : seul le conteneur `app` le joint, par le réseau du Compose. `POSTGRES_PASSWORD` entre dans une URL : le générer avec `openssl rand -hex 32`, sans caractères spéciaux.
- **Trivy bloque les vulnérabilités critiques seulement**, comme le portfolio.
- **Sortie du scan de secrets jamais affichée** : elle contiendrait le secret trouvé ; seul le nombre est publié.
- **Publication sur GHCR seulement depuis `main` et les tags `v*`** : `sha-<commit>` à chaque push sur `main`, plus `v<x.y.z>` sur un tag. Les PR et `develop` construisent et analysent l'image sans la publier.
- **`sha-<commit>` n'est jamais republié** : si l'alias existe déjà, le job réanalyse son digest et le réutilise.
- **Un tag de version doit viser un commit de `main` et suivre `v<x.y.z>`** : sinon le job `image` échoue avant toute construction.

Déploiement (voir `docs/deploiement.md`) :

- **Même VPS et mêmes mécanismes que le portfolio** : image livrée par digest, clé du CD à commande forcée (`games-cd`, installé à la main par `root`, jamais par le CD), appartenance du commit à `main` vérifiée par `games-cd` lui-même, retour arrière seulement si le conteneur est en cause, seule la tête de `main` est livrée.
- **Déploiement lancé par `workflow_dispatch` sur `main`** : un `workflow_run` s'exécuterait sur `develop`, que l'environnement `production` refuse. Le job `declencher-cd` de la CI de `main` lance donc `deploiement.yml` avec `--ref main`.
- **Clé du CD distincte de celle du portfolio** : chaque clé ne peut livrer que son site.
- **Pas de script de préparation du VPS ni de script Cloudflare ici** : le VPS est préparé par le dépôt du portfolio, et ses règles de pare-feu valent pour les deux sites.
- **`revenir` ne défait pas les migrations** : une migration doit rester compatible avec l'image précédente.
- **Les scripts de `deploy/` n'ont pas de commentaires non plus** : la documentation est dans `docs/deploiement.md`.

## Pas encore en place

- **Sauvegarde hors du VPS** : les copies quotidiennes de la base (`deploy/sauvegarder.sh`) restent sur le serveur.
- **Essai des coquilles Android sur de vrais appareils** : la CI vérifie seulement qu'elles se construisent.
