#!/usr/bin/env bash
# Local development only. The server has its own deploy.sh and no demo login.
set -euo pipefail
if [[ ${1:-} == --help ]]; then
  echo 'bash kickstart.sh [--demo]   Paikallinen MySQL, migraatiot, seedit ja sovellus.'
  echo '--demo lisää 63 päivän havaintoaineiston, jos sitä ei vielä ole.'
  exit 0
fi
if (( $# > 1 )) || [[ $# == 1 && $1 != --demo ]]; then
  echo 'Usage: bash kickstart.sh [--demo]' >&2
  exit 2
fi
source "$(dirname -- "${BASH_SOURCE[0]}")/ops/local.sh"

echo 'Rakennetaan tietokannan alustustyökalu...'
build_image migrations "$setup_image"
if [[ ! -e .env ]]; then
  volume="${project}_mysql_data"
  if [[ $engine == podman ]]; then volume=aifishsort_mysql_data; fi
  if exists "$db" || "$engine" volume inspect "$volume" >/dev/null 2>&1; then
    fail 'Paikallinen tietokanta on jo olemassa. Palauta sen .env tai aseta nykyinen DB_PASSWORD tiedoston .env.example pohjalta.'
  fi
  umask 077
  tmp=$(mktemp .env.kickstart.XXXXXXXX)
  trap 'rm -f -- "$tmp"' EXIT
  "$engine" run --rm "$setup_image" node -e '
    const example = require("node:fs").readFileSync(".env.example", "utf8");
    process.stdout.write(example.replace(/=replace-with-[^\r\n]+/g, () => "=" + require("node:crypto").randomBytes(32).toString("hex")));
  ' > "$tmp"
  mv -n -- "$tmp" .env
  echo 'Luotiin paikallinen .env satunnaisilla salaisuuksilla.'
fi
require_local_env

echo 'Valmistellaan paikallinen MySQL...'
if ! exists "$db"; then
  "$engine" network inspect "$network" >/dev/null 2>&1 || "$engine" network create "$network"
  if [[ $engine == docker ]]; then
    unset DB_NAME DB_PORT DB_PASSWORD LOCAL_DB_BIND_ADDRESS
    docker compose --env-file .env -f docker-compose.local.yml -p "$project" up -d db
  else
    # Keep the existing Podman volume. Never execute .env as shell code.
    db_port=$(sed -n 's/^DB_PORT=//p' .env | tr -d '\r')
    [[ ${db_port:-3306} =~ ^[0-9]{1,5}$ ]] || fail 'Virheellinen DB_PORT.'
    podman run -d --name "$db" --network "$network" --restart unless-stopped \
      --env-file <(sed -n -e 's/^DB_PASSWORD=/MYSQL_ROOT_PASSWORD=/p' -e 's/^DB_NAME=/MYSQL_DATABASE=/p' .env | tr -d '\r') \
      -p "127.0.0.1:${db_port:-3306}:3306" -v aifishsort_mysql_data:/var/lib/mysql docker.io/library/mysql:8.0
  fi
fi
start_existing_db
echo 'Odotetaan tietokantaa ja ajetaan migraatiot sekä seedit...'
"$engine" run --rm "${local_args[@]}" "$setup_image" node bin/kickstart-db.js "$@"

exec bash ./rebuild.sh
