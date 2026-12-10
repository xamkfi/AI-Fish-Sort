#!/usr/bin/env bash
# Sourced by the deployment tools. Never source .env: it is data, not shell code.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT"
[[ -f .env ]] || { echo 'Missing .env. See .env.server.example.' >&2; exit 1; }
chmod 600 .env
mkdir -p .deploy
chmod 700 .deploy
if [[ -z "${APP_VERSION:-}" && -f .deploy/current-version ]]; then
  APP_VERSION=$(cat .deploy/current-version)
fi
export APP_VERSION=${APP_VERSION:-local}
COMPOSE=(docker compose --env-file "$ROOT/.env" -f "$ROOT/docker-compose.yml" -p aifishsort)
