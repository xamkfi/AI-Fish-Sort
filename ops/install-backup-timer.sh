#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
user=$(id -un)
[[ "$ROOT" == /home/aifishsort/AI-Fish-Sort && "$user" == aifishsort ]] || {
  echo 'Review service paths for this installation before installing the timer.' >&2; exit 1;
}
sudo tee /etc/systemd/system/aifishsort-backup.service >/dev/null <<'EOF'
[Unit]
Description=AI Fish Sort MySQL backup
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
User=aifishsort
WorkingDirectory=/home/aifishsort/AI-Fish-Sort
ExecStart=/bin/bash /home/aifishsort/AI-Fish-Sort/ops/backup.sh
UMask=0077
EOF
sudo tee /etc/systemd/system/aifishsort-backup.timer >/dev/null <<'EOF'
[Unit]
Description=Daily AI Fish Sort MySQL backup

[Timer]
OnCalendar=*-*-* 03:15:00 Europe/Helsinki
Persistent=true
RandomizedDelaySec=300

[Install]
WantedBy=timers.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now aifishsort-backup.timer
sudo systemctl start aifishsort-backup.service
sudo systemctl list-timers aifishsort-backup.timer --no-pager
