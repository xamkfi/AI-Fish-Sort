#!/usr/bin/env bash
set -euo pipefail

if [[ $# == 1 && $1 == --help ]]; then
  echo 'Run ./ops/generate-week.sh to replace its previous demo observations with 45,000 new observations for the last 63 days including today.'
  exit 0
fi
if (( $# != 0 )); then
  echo 'Unexpected arguments. See ./ops/generate-week.sh --help.' >&2
  exit 2
fi

project=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$project"

if [[ ! -s .deploy/current-version ]] || ! APP_VERSION=$(cat .deploy/current-version) || [[ -z "$APP_VERSION" ]]; then
  echo 'Missing deployed application version.' >&2
  exit 1
fi
export APP_VERSION

exec 9>.deploy/deploy.lock
flock -n 9 || { echo 'Another database or deployment command is already running.' >&2; exit 1; }
source "$project/ops/common.sh"

"${COMPOSE[@]}" exec -T -w /app/bin api node - < "$ROOT/bin/generate-demo-week.js"
