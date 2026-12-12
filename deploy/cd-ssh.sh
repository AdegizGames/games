#!/usr/bin/env bash
set -euo pipefail

dossier=/srv/games
depot=ariane-de-guise/GameJam
image=ghcr.io/ariane-de-guise/gamejam

refuser() {
    echo "Commande refusée : $1" >&2
    exit 2
}

demarrer() {
    docker compose pull --quiet
    docker compose up -d --remove-orphans --wait --wait-timeout 120
}

revenir() {
    if [[ ! -s .precedente ]]; then
        echo "Aucune livraison précédente : arrêt du conteneur." >&2
        docker compose down
        return
    fi
    cp docker-compose.yml.precedent docker-compose.yml
    sed -i "s#^GAMES_IMAGE=.*#GAMES_IMAGE=$(cat .precedente)#" .env
    demarrer
    echo "Retour à $(cat .precedente)."
}

read -r -a commande <<< "${SSH_ORIGINAL_COMMAND:-}"
cd "$dossier"

case "${commande[0]:-}" in
    livrer)
        (( ${#commande[@]} == 3 )) || refuser "livrer <commit> <digest>"
        commit="${commande[1]}"
        digest="${commande[2]}"
        [[ "$commit" =~ ^[0-9a-f]{40}$ ]] || refuser "commit invalide"
        [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || refuser "digest invalide"
        nouvelle="$image@$digest"

        statut=$(curl -fsSL --max-time 30 -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/$depot/compare/main...$commit" | jq -r .status) || refuser "impossible de vérifier que $commit appartient à main"
        [[ "$statut" == identical || "$statut" == behind ]] || refuser "$commit n'appartient pas à main ($statut)"

        curl -fsSL --max-time 30 "https://raw.githubusercontent.com/$depot/$commit/deploy/docker-compose.yml" -o docker-compose.yml.nouveau
        GAMES_IMAGE="$nouvelle" docker compose -f docker-compose.yml.nouveau config -q

        actuelle="$(sed -n 's/^GAMES_IMAGE=//p' .env)"
        if [[ -n "$actuelle" && "$actuelle" != "$nouvelle" ]]; then
            printf '%s\n' "$actuelle" > .precedente
            cp docker-compose.yml docker-compose.yml.precedent
        fi
        mv docker-compose.yml.nouveau docker-compose.yml
        sed -i "s#^GAMES_IMAGE=.*#GAMES_IMAGE=$nouvelle#" .env
        printf '%s %s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$commit" "$nouvelle" >> livraisons.log

        if ! demarrer; then
            echo "Le conteneur n'est pas devenu sain : retour en arrière." >&2
            docker compose logs --no-color --tail 50 app >&2 || true
            revenir
            exit 1
        fi
        echo "Livré : $nouvelle ($commit)."
        ;;
    revenir)
        (( ${#commande[@]} == 1 )) || refuser "revenir"
        revenir
        ;;
    etat)
        (( ${#commande[@]} == 1 )) || refuser "etat"
        sed -n 's/^GAMES_IMAGE=//p' .env
        docker ps --all --filter label=com.docker.compose.project=games --format '{{.Names}} {{.Status}} {{.Image}}'
        ;;
    sante)
        (( ${#commande[@]} == 1 )) || refuser "sante"
        curl -fsS --max-time 10 -o /dev/null http://127.0.0.1:8081/up
        curl -fsS --max-time 10 -o /dev/null -H 'X-Forwarded-Proto: https' http://127.0.0.1:8081/
        echo "Le conteneur répond sur 127.0.0.1:8081."
        ;;
    *)
        refuser "seules livrer, revenir, etat et sante sont permises"
        ;;
esac
