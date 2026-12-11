# Comptes, sessions et invitations

La plateforme est privée : personne ne s'inscrit sans lien d'invitation, et toutes les pages sauf `/connexion` et `/inscription` demandent une session.

## Compte

Un compte, c'est un pseudo, un courriel et un mot de passe. Rien d'autre n'est demandé.

- **Pseudo** : 3 à 20 lettres, chiffres, tirets ou soulignés. Unique sans tenir compte de la casse.
- **Courriel** : unique sans tenir compte de la casse. Le serveur n'envoie aucun courriel : l'adresse sert d'identifiant de connexion et de moyen de joindre la personne. Elle n'est donc pas vérifiée.
- **Mot de passe** : 10 à 200 caractères, haché avec argon2id (réglages par défaut de `@node-rs/argon2`, ceux que recommande l'OWASP). Aucune règle de composition : la longueur compte plus.
- **Rôle** : `joueur` ou `admin`. Il vient du lien d'invitation, jamais du formulaire.

La connexion accepte le pseudo ou le courriel.

## Premier compte administratrice

Il n'existe aucune page publique pour créer un compte administrateur. Sur le serveur :

```bash
docker compose exec app node apps/serveur/dist/cli.js inviter-admin
```

La commande affiche un lien d'inscription à usage unique, valide 7 jours. En local : `npm run cli --workspace @adegiz-games/serveur -- inviter-admin`, avec `DATABASE_URL` défini.

## Invitations

- Une administratrice crée les liens depuis `/admin`. Un lien crée un seul compte et expire après 7 jours.
- Le lien a la forme `https://games.adegiz.com/inscription#<jeton>`. Le jeton est dans le fragment de l'URL : le navigateur ne l'envoie pas au serveur à l'ouverture de la page, donc il n'apparaît ni dans les journaux de Nginx ni dans ceux de Cloudflare.
- Le jeton n'est affiché qu'une fois, à la création. La base ne garde que son empreinte SHA-256 : une fuite de la base ne donne aucun lien utilisable.
- Un lien inutilisé peut être révoqué. Un lien utilisé reste dans la liste, avec le pseudo du compte créé.
- Si l'inscription échoue (pseudo ou courriel déjà pris), le lien n'est pas consommé.

## Sessions

- À la connexion, le serveur crée un jeton aléatoire de 256 bits, envoyé dans le témoin `session` : `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS, valable 30 jours. La base ne garde que son empreinte.
- La déconnexion supprime la session en base. Les sessions expirées sont supprimées à chaque connexion réussie.
- Les réponses de `/api` portent `Cache-Control: no-store`.

## Protections

- **Tentatives de connexion** : 5 échecs par adresse IP en 15 minutes (par préfixe /64 en IPv6, puisqu'un même abonné dispose de tout le préfixe), puis refus (429) jusqu'à la fin de la fenêtre. Une réussite n'est pas comptée, mais elle n'efface pas les échecs : quelqu'un qui a un compte ne peut pas s'en servir pour remettre le compteur à zéro entre deux séries d'essais sur le compte d'une autre personne. Chaque tentative est comptée avant la vérification du mot de passe, pour qu'une rafale de requêtes simultanées ne passe pas sous la limite. Le compteur est en mémoire : il repart de zéro au redémarrage, ce qui suffit pour un seul processus.
- **Énumération des comptes** : un mauvais mot de passe et un compte inconnu donnent la même réponse, et le serveur vérifie un mot de passe leurre quand le compte n'existe pas, pour que le temps de réponse ne les distingue pas.
- **Requêtes venues d'un autre site** : pour toute méthode autre que `GET`, `HEAD` et `OPTIONS`, une requête dont l'en-tête `Origin` ne correspond pas à l'hôte est refusée (403). S'y ajoutent `SameSite=Lax` et le fait que l'API n'accepte que du JSON.
- **Coût du hachage** : à l'inscription, le mot de passe n'est haché qu'après la validation du lien, pour qu'un visiteur sans lien ne puisse pas faire travailler argon2.
- **Inscriptions simultanées** : deux inscriptions au même instant avec le même pseudo ou le même courriel se heurtent à l'index unique ; la seconde reçoit une erreur 500 et son lien n'est pas consommé. Cas accepté.
- **Validation** : chaque route décrit son corps par un schéma JSON. Les champs inconnus sont retirés avant le traitement.

## Routes

| Méthode  | Chemin                      | Accès          | Rôle                                |
| -------- | --------------------------- | -------------- | ----------------------------------- |
| `POST`   | `/api/connexion`            | public         | Ouvrir une session                  |
| `POST`   | `/api/deconnexion`          | public         | Fermer la session                   |
| `GET`    | `/api/moi`                  | connecté       | Pseudo, courriel et rôle            |
| `POST`   | `/api/invitations/verifier` | public         | Savoir si un lien est encore valide |
| `POST`   | `/api/inscription`          | public         | Créer un compte avec un lien        |
| `POST`   | `/api/invitations`          | administration | Créer un lien                       |
| `GET`    | `/api/invitations`          | administration | Lister les liens, sans leurs jetons |
| `DELETE` | `/api/invitations/:id`      | administration | Révoquer un lien inutilisé          |

## Base de données

PostgreSQL. Les migrations sont les fichiers `apps/serveur/migrations/*.sql`, appliqués dans l'ordre des noms au démarrage du serveur, chacun dans une transaction, et notés dans la table `migrations`. Une migration appliquée ne se modifie plus : un changement de schéma est un nouveau fichier.
