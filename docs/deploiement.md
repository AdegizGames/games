# Déploiement

Le site tourne sur le même VPS OVH que le portfolio (`adegiz.com`), derrière le proxy de Cloudflare. Nginx reçoit le trafic HTTPS et le transmet au conteneur de l'application, lié à `127.0.0.1:8081`. PostgreSQL tourne dans le même Compose, sans port publié.

```text
Visiteur ──HTTPS──► Cloudflare ──HTTPS──► Nginx (Let's Encrypt) ──HTTP──► 127.0.0.1:8081 ──► conteneur app (Node) ──► conteneur bd (PostgreSQL)
```

Le VPS est déjà préparé par le guide du portfolio (`docs/deploiement.md` du dépôt `ariane-de-guise/Portfolio`) : SSH sans mot de passe, pare-feu, Docker, Nginx, Certbot, et ports 80 et 443 réservés aux adresses de Cloudflare. Ce guide ne refait rien de cela : il ajoute un deuxième site à côté du premier.

Les fichiers utilisés sur le VPS sont dans [`deploy/`](../deploy) :

| Fichier                                                      | Rôle                                                                        |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| [`nginx/games.conf`](../deploy/nginx/games.conf)             | Site Nginx de `games.adegiz.com` ; Certbot y ajoute le HTTPS                |
| [`docker-compose.yml`](../deploy/docker-compose.yml)         | Conteneurs de production : application par digest, PostgreSQL et son volume |
| [`env.production.example`](../deploy/env.production.example) | Modèle du `.env` de production, sans secret                                 |
| [`cd-ssh.sh`](../deploy/cd-ssh.sh)                           | Commande forcée de la clé du CD, installée sous le nom `games-cd`           |
| [`sauvegarder.sh`](../deploy/sauvegarder.sh)                 | Copie quotidienne de la base, installée sous le nom `games-sauvegarde`      |

Les commandes se lancent dans WSL sur le poste (`poste$`) ou sur le VPS (`vps$`). Remplacer `<IP>` par l'adresse IPv4 du VPS.

Les fichiers sont téléchargés depuis la version en production, `main`. Avant la première livraison, `deploy/` n'existe que sur `develop` : pour la première installation seulement, utiliser `develop`.

```bash
vps$ REF=main
```

## 1. DNS

Dans Cloudflare, **DNS › Records**, ajouter l'enregistrement en **DNS only** (nuage gris) pour l'instant :

| Type | Nom     | Valeur |
| ---- | ------- | ------ |
| `A`  | `games` | `<IP>` |

```bash
poste$ dig +short games.adegiz.com
```

La commande doit répondre `<IP>` avant la section 2.

## 2. Nginx et HTTPS

Installer le site :

```bash
vps$ sudo curl -fsSL https://raw.githubusercontent.com/ariane-de-guise/GameJam/$REF/deploy/nginx/games.conf -o /etc/nginx/sites-available/games.conf
vps$ sudo ln -s /etc/nginx/sites-available/games.conf /etc/nginx/sites-enabled/games.conf
vps$ sudo nginx -t && sudo systemctl reload nginx
```

Le pare-feu ne laisse entrer que Cloudflare sur les ports 80 et 443, et l'enregistrement est encore en DNS only : Let's Encrypt ne peut donc pas joindre le VPS. Ouvrir le port 80 le temps d'obtenir le certificat, puis le refermer :

```bash
vps$ sudo ufw allow 80/tcp
vps$ sudo certbot --nginx -d games.adegiz.com --redirect
vps$ sudo ufw delete allow 80/tcp
vps$ sudo ufw status
```

Vérifier dans la sortie de `ufw status` qu'il ne reste que SSH et les règles marquées `cloudflare`.

Passer ensuite l'enregistrement `games` en **Proxied** (nuage orange). Le mode SSL/TLS **Full (strict)** et la lecture de `CF-Connecting-IP` par Nginx valent déjà pour tout le domaine. Certbot renouvelle ensuite le certificat à travers Cloudflare, comme pour le portfolio.

```bash
poste$ curl -sI https://games.adegiz.com | grep -i '^server'
```

La réponse doit être `server: cloudflare`. Tant que l'application n'est pas déployée, le site répond `502 Bad Gateway` : c'est attendu.

## 3. Fichiers de l'application

```bash
vps$ sudo install -d -o ubuntu -g ubuntu -m 0750 /srv/games
vps$ cd /srv/games
vps$ curl -fsSLO https://raw.githubusercontent.com/ariane-de-guise/GameJam/$REF/deploy/docker-compose.yml
vps$ curl -fsSL https://raw.githubusercontent.com/ariane-de-guise/GameJam/$REF/deploy/env.production.example -o .env
vps$ chmod 600 .env
vps$ sed -i "s#^POSTGRES_PASSWORD=.*#POSTGRES_PASSWORD=$(openssl rand -hex 32)#" .env
```

`POSTGRES_PASSWORD` est généré sur le VPS et n'en sort jamais. Il entre dans une URL : `openssl rand -hex` ne produit que des caractères sûrs. `GAMES_IMAGE` reste vide : le CD le remplit avec le digest de l'image à livrer, puis démarre les conteneurs.

`ANTHROPIC_API_KEY` est la clé de l'arbitre des jeux de mots (voir `docs/jeux.md`). Elle se crée dans la console d'Anthropic et s'ajoute à la main dans `/srv/games/.env` ; elle n'est ni dans le dépôt ni dans GitHub. Sans elle, les jeux passent au vote des joueurs. Elle est lue au démarrage du conteneur : après l'avoir changée, relancer avec `docker compose up -d` dans `/srv/games`.

`GOOGLE_MAPS_CLE` est la clé Google Maps Platform du mode Street View de Géo-Flair (voir `docs/jeux.md`). Elle se crée dans la console Google Cloud, avec la seule API « Maps JavaScript » et une restriction aux sites `https://games.adegiz.com/*`, et s'ajoute de la même façon dans `/srv/games/.env`. Sans elle, Géo-Flair garde ses photos. Google facture les panoramas affichés au-delà du quota gratuit : garder un budget et une alerte sur le projet Google Cloud.

Ne pas changer `POSTGRES_PASSWORD` après le premier démarrage : PostgreSQL ne lit cette variable qu'à la création du volume.

## 4. Déploiement continu

### Fonctionnement

| Événement                       | Effet                                                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| PR fusionnée dans `develop`     | CI seulement (tests, image construite et analysée, non publiée). Rien n'est déployé.                                         |
| PR `develop` → `main` fusionnée | CI de `main` : l'image `sha-<commit>` est publiée sur GHCR, puis le job `declencher-cd` lance **Déploiement** sur ce commit. |

Le workflow **Déploiement** (`.github/workflows/deploiement.yml`) :

1. vérifie que le commit est la tête de `main` (un commit plus ancien n'est livré que si l'entrée `ancien` est cochée) et lit le digest de `sha-<commit>` sur GHCR ;
2. se connecte au VPS en SSH par son IP, avec la clé du CD et la clé d'hôte vérifiée (`StrictHostKeyChecking=yes`) ;
3. demande `livrer <commit> <digest>` : sur le VPS, `games-cd` télécharge le `docker-compose.yml` de ce commit, mémorise l'image en service, écrit la nouvelle image par digest dans `.env`, puis `docker compose up --wait` attend que les conteneurs soient sains. Sinon, il revient lui-même à l'image précédente. Relivrer l'image déjà en service ne change pas la cible du retour arrière ;
4. vérifie `https://games.adegiz.com/up` et `https://games.adegiz.com/` à travers Cloudflare. En cas d'échec, il demande `sante` : si le conteneur répond sur `127.0.0.1:8081`, la panne est ailleurs (Cloudflare, DNS, Nginx) et la livraison est conservée ; sinon il demande `revenir`. Dans les deux cas, le run reste rouge.

Une seule livraison tourne à la fois. Sur le VPS, `/srv/games/livraisons.log` garde l'historique des livraisons, et `.precedente` l'image vers laquelle `revenir` retourne.

Les migrations de la base sont appliquées par l'application à son démarrage. `revenir` ramène l'image précédente, pas le schéma : une migration doit rester compatible avec la version d'avant, ou être livrée en deux temps.

### Clé du CD : une commande forcée

La clé du CD ne peut pas ouvrir de shell. Sa ligne dans `~ubuntu/.ssh/authorized_keys` commence par `restrict,command="/usr/local/bin/games-cd"` : toute connexion avec elle exécute `games-cd`, qui n'accepte que `livrer <commit> <digest>`, `revenir`, `etat` et `sante`, avec des arguments validés. Avant de télécharger le `docker-compose.yml` d'un commit, `livrer` demande à l'API de GitHub que ce commit appartienne à `main`. C'est une clé distincte de celle du portfolio : chacune ne peut livrer que son propre site.

`games-cd` est [`deploy/cd-ssh.sh`](../deploy/cd-ssh.sh), installé à la main, appartenant à `root` :

```bash
poste$ scp deploy/cd-ssh.sh ubuntu@<IP>:/tmp/cd-ssh.sh
vps$ sudo install -o root -g root -m 0755 /tmp/cd-ssh.sh /usr/local/bin/games-cd && rm /tmp/cd-ssh.sh
```

Le CD ne met jamais `games-cd` à jour lui-même : après une modification de `deploy/cd-ssh.sh` livrée sur `main`, le réinstaller ainsi.

Créer et installer la clé (une seule fois) :

```bash
poste$ ssh-keygen -t ed25519 -N '' -C github-actions-cd-games -f /tmp/cd-games
poste$ printf 'restrict,command="/usr/local/bin/games-cd" %s\n' "$(cat /tmp/cd-games.pub)" | ssh ubuntu@<IP> 'cat >> ~/.ssh/authorized_keys'
poste$ gh secret set CD_SSH_KEY --repo ariane-de-guise/GameJam --env production < /tmp/cd-games
poste$ ssh-keyscan -t ed25519 <IP> | gh secret set CD_SSH_KNOWN_HOSTS --repo ariane-de-guise/GameJam --env production
poste$ shred -u /tmp/cd-games /tmp/cd-games.pub
```

Comparer la clé d'hôte obtenue par `ssh-keyscan` avec celle du VPS (`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` sur le VPS) avant de la croire. Pour révoquer la clé du CD, retirer la ligne `github-actions-cd-games` de `~ubuntu/.ssh/authorized_keys`.

### Environnement GitHub `production`

| Réglage               | Valeur                                                      |
| --------------------- | ----------------------------------------------------------- |
| Branches de livraison | `main` seulement                                            |
| `CD_SSH_CIBLE`        | Variable : `ubuntu@<IP>`                                    |
| `CD_SSH_KEY`          | Secret : clé privée du CD                                   |
| `CD_SSH_KNOWN_HOSTS`  | Secret : clé d'hôte ED25519 du VPS, au format `known_hosts` |

Le paquet `ghcr.io/ariane-de-guise/gamejam` doit être public pour que le VPS télécharge l'image sans jeton. GHCR le crée privé à la première publication : le rendre public une fois (sur GitHub, paquet `gamejam` du profil › Package settings › Change visibility), puis relancer **Déploiement**.

### Suivre et intervenir

- Onglet **Actions** › **Déploiement** : un run par livraison, avec le digest livré dans le résumé.
- Redéployer la tête de `main`, ou revenir volontairement à un commit plus ancien de `main` déjà publié :

    ```bash
    poste$ gh workflow run deploiement.yml --repo ariane-de-guise/GameJam --ref main
    poste$ gh workflow run deploiement.yml --repo ariane-de-guise/GameJam --ref main -f commit=<sha> -f ancien=true
    ```

- État et retour arrière depuis le VPS :

    ```bash
    vps$ cd /srv/games && docker compose ps && tail livraisons.log
    vps$ SSH_ORIGINAL_COMMAND=revenir /usr/local/bin/games-cd
    ```

## 5. Premier compte

Une fois la première livraison faite, créer le lien d'inscription de l'administratrice :

```bash
vps$ cd /srv/games && docker compose exec app node apps/serveur/dist/cli.js inviter-admin
```

Ouvrir le lien affiché, créer le compte, puis inviter les autres depuis `/admin`. Voir [`comptes.md`](comptes.md).

## 6. Sauvegarde de la base

Les comptes vivent dans le volume Docker `games_bd`. [`deploy/sauvegarder.sh`](../deploy/sauvegarder.sh) en fait une copie compressée dans `/srv/games/sauvegardes/`, vérifie l'archive, refuse une copie anormalement petite et supprime les copies de plus de 14 jours. Il s'installe à la main, comme `games-cd`, avec une tâche quotidienne :

```bash
poste$ scp deploy/sauvegarder.sh ubuntu@<IP>:/tmp/sauvegarder.sh
vps$ sudo install -o root -g root -m 0755 /tmp/sauvegarder.sh /usr/local/bin/games-sauvegarde && rm /tmp/sauvegarder.sh
vps$ echo '17 4 * * * ubuntu /usr/local/bin/games-sauvegarde >> /srv/games/sauvegardes/journal.log 2>&1' | sudo tee /etc/cron.d/games-sauvegarde
vps$ /usr/local/bin/games-sauvegarde
```

La dernière commande fait une première copie et crée le dossier. Chaque nuit à 4 h 17 (heure du VPS), `journal.log` reçoit une ligne par copie.

Restaurer une copie : vérifier l'archive, copier d'abord l'état actuel, puis restaurer dans une seule transaction, application arrêtée. Si l'archive est abîmée ou si une instruction échoue, rien n'est modifié.

```bash
vps$ cd /srv/games && gzip -t sauvegardes/games-<date>.sql.gz
vps$ /usr/local/bin/games-sauvegarde
vps$ docker compose stop app
vps$ gunzip -c sauvegardes/games-<date>.sql.gz | docker compose exec -T bd psql -U games -d games -v ON_ERROR_STOP=1 --single-transaction -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;' -f -
vps$ docker compose start app
```

Les copies restent sur le VPS : elles protègent d'une erreur de manipulation ou d'une migration ratée, pas de la perte du serveur. Une copie hors du VPS reste à mettre en place.

## Points de contrôle

- Le conteneur `app` n'écoute que sur `127.0.0.1:8081`, et `bd` ne publie aucun port : Docker contourne `ufw` pour les ports publiés, il ne faut donc jamais en publier un sur toutes les interfaces.
- `trustProxy` : le serveur fait confiance aux en-têtes `X-Forwarded-*` de Nginx, pour marquer le témoin de session `Secure` et pour lire l'adresse du visiteur. Seul Nginx peut joindre le port 8081, et il reçoit de Cloudflare l'adresse réelle par `CF-Connecting-IP`.
- Le port 8080 du VPS appartient au portfolio : les deux sites ne partagent que Nginx, Docker et le pare-feu.
