#!/usr/bin/env bash
# Normal update: bash deploy.sh. First install / an already fetched revision: --no-pull.
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/ops/common.sh"
mode=${1:-}
[[ -z "$mode" || "$mode" == --no-pull ]] || { echo 'Usage: bash deploy.sh [--no-pull]' >&2; exit 2; }
exec 9>.deploy/deploy.lock
flock -n 9 || { echo 'Another deployment is running.' >&2; exit 1; }
[[ -z "$(git status --porcelain --untracked-files=normal)" ]] || {
  echo 'Deployment stopped: commit or remove worktree changes first.' >&2; exit 1;
}
if [[ -z "$mode" ]]; then
  [[ "$(git branch --show-current)" == main ]] || { echo 'Updates require the main branch.' >&2; exit 1; }
  GIT_TERMINAL_PROMPT=0 git pull --ff-only origin main
  # Reload the deployment code from the revision that was just fetched.
  flock -u 9
  exec bash "$ROOT/deploy.sh" --no-pull
fi
export APP_VERSION
APP_VERSION=$(git rev-parse --short=12 HEAD)
"${COMPOSE[@]}" config --quiet
if grep -Eq '^(DB_USER=root|[A-Z_]+=replace-with)' .env; then
  echo 'Set real secrets and a non-root DB_USER in .env before deploying.' >&2; exit 1;
fi
echo "Building application from Git revision $APP_VERSION..."
"${COMPOSE[@]}" build --pull api migrate
# Starting a missing database is safe. Updating MySQL itself is a separate operation.
"${COMPOSE[@]}" up -d --no-recreate --wait --wait-timeout 240 db
previous=$(cat .deploy/current-version 2>/dev/null || true)
running=$("${COMPOSE[@]}" ps --status running -q api)
if [[ -n "$running" ]]; then
  # Freeze app writes while backing up and applying schema changes.
  "${COMPOSE[@]}" stop api
fi
failure() {
  echo 'Deployment failed. The database and backups have been retained.' >&2
  echo 'Inspect: docker compose logs --tail 80 api db' >&2
  echo 'Schema changes are not automatically undone; see docs/linux-deployment.md.' >&2
}
trap failure ERR
if [[ -n "$previous" || -n "$running" ]]; then
  bash ops/backup.sh
fi
"${COMPOSE[@]}" run --rm --no-deps migrate
"${COMPOSE[@]}" up -d --no-deps --wait --wait-timeout 120 api
"${COMPOSE[@]}" exec -T api node -e "fetch('http://127.0.0.1:3000/health').then(async r=>{if(!r.ok)process.exit(1);console.log(await r.text())}).catch(()=>process.exit(1))"
if [[ -n "$previous" ]]; then printf '%s\n' "$previous" >.deploy/previous-version; fi
printf '%s\n' "$APP_VERSION" >.deploy/current-version
printf '%s %s\n' "$(date -u +%FT%TZ)" "$(git rev-parse HEAD)" >>.deploy/history
echo "Deployment ready: $APP_VERSION"
