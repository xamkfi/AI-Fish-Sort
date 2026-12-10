#!/usr/bin/env bash
set -euo pipefail
domain=${1:?Usage: bash ops/configure-https.sh your.public.domain}
[[ "$domain" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ && "$domain" == *.* && "$domain" != *..* ]] || {
  echo 'Invalid DNS name.' >&2; exit 1;
}
sudo -n true
sudo install -d -m 0755 /var/www/letsencrypt/.well-known/acme-challenge
config=/etc/nginx/sites-available/aifishsort
if [[ ! -e /etc/letsencrypt/live/$domain/fullchain.pem ]]; then
  sudo tee "$config" >/dev/null <<EOF
server {
    listen 80;
    server_name $domain;
    location ^~ /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://\$host\$request_uri; }
}
EOF
  sudo ln -sfn "$config" /etc/nginx/sites-enabled/aifishsort
  if [[ -L /etc/nginx/sites-enabled/default ]]; then sudo unlink /etc/nginx/sites-enabled/default; fi
  sudo nginx -t
  sudo systemctl reload nginx
  acme_contact=(--register-unsafely-without-email)
  if [[ -n "${ACME_EMAIL:-}" ]]; then acme_contact=(--email "$ACME_EMAIL"); fi
  sudo certbot certonly --webroot -w /var/www/letsencrypt -d "$domain" --non-interactive --agree-tos "${acme_contact[@]}"
fi
sudo tee "$config" >/dev/null <<EOF
server {
    listen 80;
    server_name $domain;
    location ^~ /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://\$host\$request_uri; }
}
server {
    listen 443 ssl;
    server_name $domain;
    ssl_certificate /etc/letsencrypt/live/$domain/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$domain/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    client_max_body_size 1m;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 5s;
        proxy_read_timeout 60s;
    }
}
EOF
sudo ln -sfn "$config" /etc/nginx/sites-enabled/aifishsort
sudo install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nnginx -t && systemctl reload nginx\n' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/aifishsort-nginx.sh >/dev/null
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/aifishsort-nginx.sh
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl enable --now certbot.timer
echo "HTTPS configured: https://$domain"
