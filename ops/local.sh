#!/usr/bin/env bash
# Shared by the two local entry points only. Server scripts use ops/common.sh.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export MSYS_NO_PATHCONV=1

fail() { echo "Virhe: $*" >&2; exit 1; }
[[ ! -e .deploy/current-version && ${NODE_ENV:-} != production ]] || fail 'Vain paikalliseen kehitykseen. Palvelimella käytetään deploy.sh-skriptiä.'
if [[ -f .env ]] && grep -Eq '^[[:space:]]*(MYSQL_ROOT_PASSWORD[[:space:]]*=|NODE_ENV[[:space:]]*=.*production)' .env; then
  fail 'Palvelimen .env ei sovellu paikalliseen demoasennukseen.'
fi

engine=${FISH_CONTAINER_ENGINE:-}
if [[ -z $engine ]]; then
  if command -v docker >/dev/null; then engine=docker; else engine=podman; fi
fi
[[ $engine == docker || $engine == podman ]] || fail 'FISH_CONTAINER_ENGINE: docker tai podman'
command -v "$engine" >/dev/null || fail 'Asenna Docker tai Podman.'
if [[ $engine == docker ]]; then
  endpoint=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}
  [[ $endpoint == unix://* || $endpoint == npipe://* ]] || fail 'Valitse paikallinen Docker-yhteys.'
elif [[ -n ${CONTAINER_HOST:-} || -n ${CONTAINER_CONNECTION:-} ]]; then
  fail 'Valitse paikallinen Podman-yhteys.'
fi
"$engine" info >/dev/null || fail "Käynnistä $engine ja yritä uudelleen."

db=aifishsort_mysql
app=ai-fish-sort-api
network=ai-fish-sort-net
project=ai-fish-sort-db
setup_image=ai-fish-sort-kickstart
port=${FISH_HTTP_PORT:-3000}
[[ $port =~ ^[1-9][0-9]{0,4}$ && $port -le 65535 ]] || fail 'Virheellinen FISH_HTTP_PORT.'
exists() { "$engine" container inspect "$1" >/dev/null 2>&1; }
if exists "$app"; then
  old_image=$("$engine" inspect --format '{{.Config.Image}}' "$app")
  old_image=${old_image##*/}
  [[ ${old_image%:*} == "$app" || ${old_image%:*} == "$setup_image" ]] ||
    fail "Kontin $app nimi on jo muussa käytössä."
fi

build_image() {
  "$engine" build --target "$1" -t "$2" .
}

require_local_env() {
  [[ -f .env ]] || fail 'Paikallinen .env puuttuu. Aja ensin kickstart.'
  for key in DB_PASSWORD SESSION_SECRET SORTER_API_BEARER_TOKEN; do
    if ! grep -Eq "^${key}=[^[:space:]]" .env || grep -q "^${key}=replace-with-" .env; then
      fail "Täytä .env-tiedoston arvo $key ennen käynnistystä."
    fi
  done
  grep -Eq '^DB_USER=root[[:space:]]*$' .env || fail 'Paikallinen MySQL tarvitsee .env-asetuksen DB_USER=root.'
  grep -Eq '^DB_NAME=[^[:space:]]' .env || fail 'Täytä .env-tiedoston arvo DB_NAME.'
}

start_existing_db() {
  exists "$db" || fail 'Paikallinen MySQL puuttuu. Aja ensin kickstart.'
  "$engine" network inspect "$network" >/dev/null 2>&1 || "$engine" network create "$network"
  if [[ $("$engine" inspect --format '{{.State.Running}}' "$db") != true ]]; then
    "$engine" start "$db"
  fi
  # Older Podman installations only used the default network.
  if ! "$engine" inspect --format '{{json .NetworkSettings.Networks}}' "$db" | grep -Fq "\"$network\""; then
    "$engine" network connect "$network" "$db"
  fi
}

local_args=(--network "$network" --env-file .env -e NODE_ENV=development
  -e "DB_HOST=$db" -e DB_PORT=3306 -e SESSION_COOKIE_SECURE=false -e TRUST_PROXY=false)
