#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf '%s\n' 'Usage: ops/seed.sh [--local] [SEED_FILE ...]' \
    'With no seed files specified, runs every seed for the selected environment.' \
    'Production runs all data seeds. The demo admin seed is for --local only.'
}

local_database=false
if [[ ${1:-} == --local ]]; then
  local_database=true
  shift
fi
if [[ ${1:-} == --help ]]; then
  usage
  exit 0
fi

project=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$project"

# Restrict Sequelize to the selected files while keeping its normal seed history.
seed_command=$(cat <<'BASH'
set -euo pipefail
mode=$1
shift

files=("$@")
if (( $# == 0 )); then
  shopt -s nullglob
  files=(seeders/[0-9]*.js)
fi

selection=$(mktemp -d "$PWD/seeders/.seed-selection.XXXXXXXX")
trap 'rm -f -- "$selection/"*.js; rmdir -- "$selection"' EXIT
for file in "${files[@]}"; do
  seed=${file#seeders/}
  if [[ ! $seed =~ ^[0-9][[:alnum:]_-]*\.js$ || ! -f seeders/$seed ]]; then
    printf 'Unknown seed file: %s\n' "$file" >&2
    exit 2
  fi
  if [[ $mode == production && $seed == 20260420001004-admin-user.js ]]; then
    if (( $# == 0 )); then continue; fi
    echo 'The demo admin seed is for local development only.' >&2
    exit 2
  fi
  cp -- "seeders/$seed" "$selection/"
done
node ./node_modules/sequelize-cli/lib/sequelize db:seed:all --seeders-path "$selection"
BASH
)

if [[ $local_database == true ]]; then
  [[ ! -f .deploy/current-version ]] || { echo '--local requires a development checkout.' >&2; exit 2; }
  [[ -f .env ]] || { echo 'Missing local .env. See .env.example.' >&2; exit 1; }
  NODE_ENV=development bash -c "$seed_command" seed development "$@"
  exit
fi

if [[ ! -d .deploy ]]; then
  echo 'Missing deployment state. Use --local for the development database.' >&2
  exit 1
fi
exec 9>.deploy/deploy.lock
flock -n 9 || { echo 'A deployment, migration or seed run is already in progress.' >&2; exit 1; }

if [[ ! -s .deploy/current-version ]] || ! APP_VERSION=$(cat .deploy/current-version) || [[ -z "$APP_VERSION" ]]; then
  echo 'Missing deployed application version.' >&2
  exit 1
fi
export APP_VERSION
unset DB_NAME DB_USER DB_PASSWORD
source "$project/ops/common.sh"

if ! "${COMPOSE[@]}" config --environment | awk '
  /^DB_NAME=./ { database = 1 }
  /^DB_USER=./ && $0 != "DB_USER=root" { user = 1 }
  END { exit !(database && user) }
'; then
  echo 'Set DB_NAME and a non-root DB_USER explicitly in production .env.' >&2
  exit 1
fi

"${COMPOSE[@]}" run --rm --no-deps -T migrate bash -c "$seed_command" seed production "$@"
