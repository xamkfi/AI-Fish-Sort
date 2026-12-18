#!/usr/bin/env bash
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"
set -euo pipefail

if [[ $# == 1 && $1 == --help ]]; then
  echo 'bash generate-week.sh   Uusii 45 000 demohavaintoa 63 päivälle paikallisesti tai palvelimella.'
  exit 0
fi
if (( $# != 0 )); then
  echo 'Unexpected arguments. See ./generate-week.sh --help.' >&2
  exit 2
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

# Kickstart runs a standalone app container with its own database settings.
if [[ ! -d .deploy ]]; then
  source ./ops/local.sh
  exists "$app" || fail 'Paikallinen sovellus puuttuu. Aja ensin bash kickstart.sh.'
  [[ $("$engine" inspect --format '{{.State.Running}}' "$app") == true ]] ||
    fail 'Paikallinen sovellus on pysäytetty. Aja ensin bash rebuild.sh.'
  exec "$engine" exec -i -w /app/bin -e "DB_HOST=$db" -e DB_PORT=3306 "$app" node - < bin/generate-demo-week.js
fi

# Compose exec finds the running service by project and service name.
exec 9>.deploy/deploy.lock
flock -n 9 || { echo 'Another database or deployment command is already running.' >&2; exit 1; }
docker compose --env-file "$PWD/.env" -f "$PWD/docker-compose.yml" -p aifishsort \
  exec -T -w /app/bin api node - < bin/generate-demo-week.js
