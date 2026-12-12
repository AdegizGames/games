# Applications Android et Fire TV

Les deux applications sont des coquilles : une fenêtre de navigateur plein écran (WebView) qui ouvre `https://games.adegiz.com`. Elles ne contiennent ni jeu ni logique : une livraison du site suffit pour mettre les jeux à jour, sans réinstaller quoi que ce soit.

| Application          | Identifiant                   | Ouvre      | Écran                                                              |
| -------------------- | ----------------------------- | ---------- | ------------------------------------------------------------------ |
| GameJam (cellulaire) | `com.adegiz.games.cellulaire` | `/manette` | Portrait                                                           |
| GameJam (téléviseur) | `com.adegiz.games.tele`       | `/tele`    | Paysage, écran toujours allumé, bannière dans l'accueil du Fire TV |

Un seul projet Gradle, `apps/android`, avec deux variantes (`cellulaire` et `tele`) du même code (`MainActivity.java`).

## Ce que fait la coquille

- Elle ne navigue que sur `https://games.adegiz.com` : tout autre lien est ignoré.
- Elle garde la session d'une ouverture à l'autre (témoins du WebView).
- Sans réseau, elle affiche un message et réessaie toutes les 5 secondes.
- Le bouton Retour revient à la page précédente avant de quitter (par un rappel de retour enregistré auprès du système sur Android 13 et plus, par `onBackPressed` avant).
- Le contenu reste à l'intérieur de l'encoche.
- **Tuile du Fire TV** : pour une application installée hors de sa boutique, l'accueil du Fire TV ignore la bannière et affiche l'icône, en carré, au centre d'une tuile grise (vérifié sur l'appareil : une icône large y est écrasée en carré, et l'icône de l'activité est ignorée). La variante téléviseur a donc sa propre icône à fond transparent, avec le dé et le nom (`icone_tele.png`, 512 × 512), pour que la tuile paraisse d'un seul tenant ; la bannière reste déclarée pour les autres accueils Android TV. L'accueil garde le nom et l'image en cache, même après un redémarrage : il faut désinstaller puis réinstaller pour les rafraîchir, ce qui oblige à jumeler le téléviseur de nouveau.
- **En arrière-plan** : quand on quitte l'application (touche Accueil), la WebView est mise en pause (`onStop`) et le site coupe sa musique et ses vidéos dès que la page est cachée (`suivreLaVisibilite` dans `apps/web/src/son.ts`) ; tout reprend au retour.
- **Cellulaire** : plein écran immersif. Les barres du système sont masquées dès que la fenêtre a le focus (`masquerLesBarres`) ; un balayage depuis le bord les fait réapparaître un instant.
- **Cellulaire** : un lien `https://games.adegiz.com/manette#<code>` (le code QR du téléviseur) ouvre l'application plutôt que le navigateur. Android vérifie pour cela `https://games.adegiz.com/.well-known/assetlinks.json`, servi par le site (`apps/web/public/.well-known/assetlinks.json`), qui porte l'empreinte publique de la clé de signature.

## Construction

La CI construit les deux applications à chaque PR (job `android`, version d'essai non signée pour la diffusion, gardée 7 jours dans les artefacts du run). À chaque tag `v<x.y.z>`, le job `android-livraison` construit les versions signées et les joint à la release GitHub. Si la release n'existe pas encore après 5 minutes, il la crée. Il attend le job `image`, qui refuse un tag ne visant pas un commit de `main` : la clé de signature n'est jamais exposée au code d'un commit non livré.

- `adegiz-games-cellulaire-v<x.y.z>.apk`
- `adegiz-games-tele-v<x.y.z>.apk`

Il n'y a pas de wrapper Gradle dans le dépôt : la CI installe la version de Gradle indiquée dans `.github/workflows/ci.yml`. En local, avec Gradle et le SDK Android installés : `gradle -p apps/android assembleDebug`.

## Signature

Android n'accepte une mise à jour que si elle est signée par la même clé que la version installée. La clé de signature a été créée une fois, sur le poste d'Ariane :

- fichier `~/.config/adegiz-games/signature.jks` et son mot de passe `signature.motdepasse`, dans WSL, lisibles par elle seule. **À copier en lieu sûr** : si cette clé est perdue, il faudra désinstaller les applications avant d'installer une version signée par une nouvelle clé ;
- copie dans les secrets `SIGNATURE_ANDROID` (le fichier en base64) et `SIGNATURE_MOT_DE_PASSE` de l'environnement GitHub `signature`, que seuls les tags `v*` peuvent utiliser.

La clé ne doit jamais entrer dans le dépôt (`*.jks` est ignoré dans `apps/android`).

## Installer sur un cellulaire Android

1. Sur le cellulaire, ouvrir la dernière release : https://github.com/ariane-de-guise/GameJam/releases/latest
2. Télécharger `adegiz-games-cellulaire-v<x.y.z>.apk`.
3. Ouvrir le fichier. Android demande d'autoriser le navigateur à installer des applications : accepter, puis installer.

Play Protect peut afficher un avertissement, puisque l'application ne vient pas du Play Store : choisir « Installer quand même ».

## Installer sur le Fire TV

1. Sur le Fire TV : **Paramètres › Ma Fire TV › À propos**, sélectionner le nom de l'appareil 7 fois pour afficher les options pour les développeurs, puis activer **Débogage ADB**.
2. Noter l'adresse IP : **Paramètres › Ma Fire TV › À propos › Réseau**.
3. Sur le poste, dans WSL, télécharger l'APK du téléviseur puis :

    ```bash
    poste$ adb connect <IP-du-Fire-TV>:5555
    poste$ adb install -r adegiz-games-tele-v<x.y.z>.apk
    ```

    Le Fire TV affiche une demande d'autorisation à la première connexion : accepter.

4. L'application apparaît dans **Vos applications et chaînes**. À l'ouverture, elle affiche le code de jumelage (voir [`salles.md`](salles.md)).

Pour mettre à jour : refaire l'étape 3 avec le nouvel APK.

## Limites

- Les coquilles n'ont pas été essayées sur un appareil réel : la CI vérifie seulement qu'elles se construisent.
- Pas de version iOS.
- La navigation à la télécommande repose sur le WebView, qui déplace le focus entre les boutons de la page.
