#!/usr/bin/env bash
set -euo pipefail

dossier=/srv/games
destination="$dossier/sauvegardes"
jours_conserves=14

mkdir -p "$destination"
chmod 700 "$destination"

fichier="$destination/games-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
partiel="$fichier.partiel"
trap 'rm -f "$partiel"' EXIT

cd "$dossier"
docker compose exec -T bd pg_dump -U games --no-owner games | gzip > "$partiel"
gzip -t "$partiel"

if (( $(stat -c %s "$partiel") < 1000 )); then
    echo "Sauvegarde anormalement petite : abandon." >&2
    exit 1
fi

chmod 600 "$partiel"
mv "$partiel" "$fichier"
find "$destination" -name 'games-*.sql.gz' -mtime "+$jours_conserves" -delete

echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) sauvegarde $fichier ($(stat -c %s "$fichier") octets)"
