# games.adegiz.com

Plateforme de jeux privée : le téléviseur affiche l'écran partagé, chaque cellulaire sert de manette et d'écran privé. Accès sur invitation.

Monorepo TypeScript : un serveur Fastify (`apps/serveur`) et un client Preact (`apps/web`). Le site sera hébergé sur le même VPS que [adegiz.com](https://adegiz.com).

## Démarrer en local

Prérequis : Node.js 22 ou plus.

```bash
npm install
npm run build
npm start
```

Le site est ensuite sur http://localhost:8080 : l'accueil, `/tele` pour le téléviseur et `/manette` pour le cellulaire.

Pour développer, lancer `npm run dev:serveur` et `npm run dev:web` dans deux terminaux.

## Contribuer

- `develop` est la branche par défaut. Chaque changement part d'une branche `feature/<sujet>` et revient par une PR vers `develop`.
- Une PR `develop` → `main` livre une version.
- Les conventions (aucun commentaire dans le code, couverture à 100 % sur le serveur, validation avant PR) sont dans [`AGENTS.md`](AGENTS.md).
- Dependabot propose chaque lundi les mises à jour mineures et correctives de npm, Docker et GitHub Actions, sur `develop`.
- Chaque PR reçoit une revue automatique de Claude (voir [`docs/revues-github.md`](docs/revues-github.md)).
- `develop` et `main` sont protégées : aucun push direct, la CI doit passer avant la fusion. Les tags `v*` ne peuvent être ni déplacés ni supprimés.

## Image Docker

L'image de production (Node, port 8080) est construite et analysée par Trivy à chaque PR. Elle est publiée sur `ghcr.io/adegizgames/games` à chaque push sur `main` (tag `sha-<commit>`) et à chaque tag de version.

```bash
docker build -t games .
docker run --rm --read-only -p 8080:8080 games
```

## Production

Le déploiement sur le VPS n'est pas encore en place. `deploy/` contient déjà le Compose de production et la configuration Nginx de `games.adegiz.com`, validés par la CI.
