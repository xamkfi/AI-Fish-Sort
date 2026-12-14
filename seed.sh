#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf '%s\n' 'Usage: seed.sh [--local] SEED_FILE [SEED_FILE ...]' \
    'Example: seed.sh 20260420001001-demo-species.js 20260420001002-demo-locations.js' \
    'Use --local for the development database configured in .env.'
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
if (( $# == 0 )); then
  usage >&2
  exit 2
fi

project=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
cd "$project"

for seed in "$@"; do
  case "$seed" in
    20260420001001-demo-species.js|20260420001002-demo-locations.js|\
    20260420001002-catch-locations.js|20260420001002-fish-batches.js|\
    20260420001003-demo-fish-observations.js|20260420001004-demo-observation-batches.js)
      ;;
    *)
      printf 'Unsupported seed file: %s\n' "$seed" >&2
      exit 2
      ;;
  esac
done

# Restrict Sequelize to the selected files while keeping its normal seed history.
seed_command=$(cat <<'BASH'
set -euo pipefail
selection=$(mktemp -d)
trap 'rm -f -- "$selection/"*.js; rmdir -- "$selection"' EXIT
for seed in "$@"; do
  cp -- "seeders/$seed" "$selection/"
done
node ./node_modules/sequelize-cli/lib/sequelize db:seed:all --seeders-path "$selection"
BASH
)

if [[ $local_database == true ]]; then
  [[ -f .env ]] || { echo 'Missing local .env. See .env.example.' >&2; exit 1; }
  NODE_ENV=development bash -c "$seed_command" seed "$@"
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

"${COMPOSE[@]}" run --rm --no-deps -T migrate bash -c "$seed_command" seed "$@"
