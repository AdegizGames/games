# GameJam (games.adegiz.com)

Plateforme de jeux privée : le téléviseur affiche l'écran partagé, chaque cellulaire sert de manette et d'écran privé. Accès sur invitation.

Monorepo TypeScript : un serveur Fastify avec PostgreSQL (`apps/serveur`) et un client Preact (`apps/web`). Le site sera hébergé sur le même VPS que [adegiz.com](https://adegiz.com).

## Démarrer en local

Prérequis : Node.js 22 ou plus, et Docker pour PostgreSQL.

```bash
npm install
docker run -d --name games-bd-essais -e POSTGRES_USER=games -e POSTGRES_PASSWORD=games -e POSTGRES_DB=games -p 127.0.0.1:54329:5432 postgres:18-alpine
export DATABASE_URL=postgres://games:games@127.0.0.1:54329/games
npm run build
npm run cli --workspace @adegiz-games/serveur -- inviter-admin
npm start
```

La commande `inviter-admin` affiche le lien qui crée le premier compte. Le site est ensuite sur http://localhost:8080 : l'accueil, `/tele` pour le téléviseur, `/manette` pour le cellulaire et `/admin` pour les invitations.

Comptes, sessions et invitations sont décrits dans [`docs/comptes.md`](docs/comptes.md). Le jumelage du téléviseur, les salles et le WebSocket sont dans [`docs/salles.md`](docs/salles.md), les jeux et leurs règles dans [`docs/jeux.md`](docs/jeux.md).

Pour développer, lancer `npm run dev:serveur` et `npm run dev:web` dans deux terminaux.

## Contribuer

- `develop` est la branche par défaut. Chaque changement part d'une branche `feature/<sujet>` et revient par une PR vers `develop`.
- Une PR `develop` → `main` livre une version.
- Les conventions (aucun commentaire dans le code, couverture à 100 % sur le serveur, validation avant PR) sont dans [`AGENTS.md`](AGENTS.md).
- Dependabot propose chaque lundi les mises à jour mineures et correctives de npm, Docker et GitHub Actions, sur `develop`.
- Chaque PR reçoit une revue automatique de Claude (voir [`docs/revues-github.md`](docs/revues-github.md)).
- `develop` et `main` sont protégées : aucun push direct, la CI doit passer avant la fusion. Les tags `v*` ne peuvent être ni déplacés ni supprimés.

## Applications Android et Fire TV

Deux coquilles (cellulaire et téléviseur) ouvrent le site en plein écran. Elles sont construites par la CI et jointes à chaque release. Installation et signature : [`docs/android.md`](docs/android.md).

## Image Docker

L'image de production (Node, port 8080) est construite et analysée par Trivy à chaque PR. Elle est publiée sur `ghcr.io/ariane-de-guise/gamejam` à chaque push sur `main` (tag `sha-<commit>`) et à chaque tag de version.

```bash
docker build -t games .
docker run --rm --read-only -p 8080:8080 -e DATABASE_URL=postgres://... games
```

## Production

Le site tourne sur le même VPS que le portfolio, derrière Cloudflare, Nginx et Let's Encrypt, avec PostgreSQL dans le même Compose. Chaque fusion dans `main` est déployée automatiquement par digest, avec vérification HTTPS et retour arrière en cas d'échec. Installation, CD et fichiers utilisés : [`docs/deploiement.md`](docs/deploiement.md).
