#!/usr/bin/env bash
set -euo pipefail
if [[ ${1:-} == --help ]]; then
  echo 'bash rebuild.sh   Rakenna ja käynnistä paikallinen sovellus. Tietokannan sisältö säilyy.'
  exit 0
fi
if (( $# != 0 )); then echo 'Usage: bash rebuild.sh' >&2; exit 2; fi
source "$(dirname -- "${BASH_SOURCE[0]}")/ops/local.sh"
require_local_env
start_existing_db

echo 'Rakennetaan paikallinen sovellus...'
build_image runtime "$app"
# Verify access before replacing a running app. No migrations or seeds here.
"$engine" run --rm "${local_args[@]}" "$app" node bin/kickstart-db.js --check

echo 'Käynnistetään sovellus...'
if exists "$app"; then
  "$engine" stop "$app"
  "$engine" rm "$app"
fi
"$engine" run -d --init --name "$app" --restart unless-stopped "${local_args[@]}" \
  -p "127.0.0.1:$port:3000" -e PORT=3000 -e DB_AUTO_SYNC=false "$app"
for ((i=0; i<45; i++)); do
  if "$engine" exec "$app" node -e "fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}).then(r => process.exit(r.ok ? 0 : 1))" >/dev/null 2>&1; then
    echo "Valmis! http://localhost:$port/   Hallinta: http://localhost:$port/login"
    exit 0
  fi
  sleep 1
done
fail "Sovellus ei käynnistynyt. Tarkista lokit komennolla $engine logs $app"
