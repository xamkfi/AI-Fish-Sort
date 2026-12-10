#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
umask 077
BACKUP_DIR=${BACKUP_DIR:-/home/aifishsort/backups}
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
exec 8>"$BACKUP_DIR/.backup.lock"
flock -n 8 || { echo 'Another backup is running.' >&2; exit 1; }
destination="$BACKUP_DIR/aifishsort-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
temporary="$destination.partial"
trap 'rm -f -- "$temporary"' EXIT
"${COMPOSE[@]}" exec -T db sh -c 'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysqldump -uroot --single-transaction --quick --routines --triggers --events --no-tablespaces --set-gtid-purged=OFF "$MYSQL_DATABASE"' | gzip >"$temporary"
gzip -t "$temporary"
mv -- "$temporary" "$destination"
echo "Backup: $destination"
