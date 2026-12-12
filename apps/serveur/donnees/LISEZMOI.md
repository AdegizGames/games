# Données du dictionnaire

`mots.txt` et `mots-courants.txt` sont dérivés de [Lexique 3.83](http://www.lexique.org) (Boris New et Christophe Pallier), diffusé sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr). Ces deux fichiers sont diffusés sous la même licence.

- `mots.txt` : toutes les formes de Lexique faites de 2 à 15 lettres, en majuscules, sans accents (« œ » devient « OE »). Sert à vérifier qu'un mot existe.
- `mots-courants.txt` : les noms, adjectifs, verbes et adverbes de 4 à 8 lettres, sous leur forme de base, dont la fréquence moyenne (films et livres) atteint 4 occurrences par million. Sert à tirer les mots à deviner.

Pour les régénérer, télécharger `Lexique383.tsv` depuis le site de Lexique, puis :

```bash
node outils/dictionnaire.mjs chemin/vers/Lexique383.tsv apps/serveur/donnees
```

## Tri des mots étrangers

Lexique vient en partie de sous-titres de films : il contient des mots anglais, des noms propres, des marques et quelques insultes racistes. `outils/trier-dictionnaire.mjs` les fait repérer par Claude (lots de 1200 formes, consigne dans le script), écrit la liste retirée dans `exclus.txt`, puis l'enlève de `mots.txt` et de `mots-courants.txt`. Les emprunts entrés dans les dictionnaires français restent (pizza, parking, house, water). Le tri n'est pas parfait : pour rendre un mot retiré à tort, l'ôter d'`exclus.txt` et le remettre dans `mots.txt`.

```bash
ANTHROPIC_API_KEY=… node outils/trier-dictionnaire.mjs apps/serveur/donnees
```
