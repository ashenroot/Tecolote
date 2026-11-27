#!/usr/bin/env bash
# Single-VPS install for Ubuntu 22.04/24.04. Run as root from the repo checkout:
#   sudo DOMAIN=example.org ./deploy/install.sh
# Safe to re-run: it updates code, venv, unit and site in place.
set -euo pipefail

DOMAIN="${DOMAIN:?set DOMAIN=your.domain}"
APP_USER=tecolote
APP_DIR=/opt/tecolote
DATA_DIR=/var/lib/tecolote
WEB_DIR=/var/www/tecolote
ENV_FILE=/etc/tecolote.env
SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)"

[[ $EUID -eq 0 ]] || { echo "run as root"; exit 1; }

echo "== packages"
apt-get update -q
apt-get install -y -q python3 python3-venv sqlite3 rsync curl gpg debian-keyring debian-archive-keyring apt-transport-https ufw

if ! command -v caddy >/dev/null; then
  echo "== caddy (official apt repo)"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q && apt-get install -y -q caddy
fi

echo "== user and directories"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$DATA_DIR" "$DATA_DIR/backups"
install -d -o "$APP_USER" -g caddy -m 755 "$WEB_DIR"
install -d -m 755 "$APP_DIR"

echo "== code"
rsync -a --delete --exclude .git --exclude .venv --exclude var --exclude .env \
  --exclude 'web/data.json' "$SRC_DIR/" "$APP_DIR/"
python3 -m venv "$APP_DIR/.venv"
"$APP_DIR/.venv/bin/pip" install -q --upgrade pip
"$APP_DIR/.venv/bin/pip" install -q "$APP_DIR"

echo "== site"
rsync -a --exclude data.json "$APP_DIR/web/" "$WEB_DIR/"
chown -R "$APP_USER":caddy "$WEB_DIR"

echo "== environment"
if [[ ! -f $ENV_FILE ]]; then
  install -m 600 -o root -g "$APP_USER" "$APP_DIR/.env.example" "$ENV_FILE"
  sed -i "s#^TECOLOTE_PAGE_URL=.*#TECOLOTE_PAGE_URL=https://$DOMAIN#" "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  echo "   created $ENV_FILE  (edit it: user agent, optional API key, ntfy)"
fi

echo "== validate config"
sudo -u "$APP_USER" bash -c "set -a; . '$ENV_FILE'; set +a; '$APP_DIR/.venv/bin/tecolote' check-config"

echo "== systemd"
install -m 644 "$APP_DIR/deploy/tecolote.service" /etc/systemd/system/tecolote.service
systemctl daemon-reload
systemctl enable --now tecolote
systemctl restart tecolote

echo "== caddy"
sed "s/__DOMAIN__/$DOMAIN/g" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "== nightly backup"
install -m 755 "$APP_DIR/deploy/backup.sh" /usr/local/bin/tecolote-backup
cat > /etc/cron.d/tecolote-backup <<EOF
17 3 * * * $APP_USER /usr/local/bin/tecolote-backup >> $DATA_DIR/backups/backup.log 2>&1
EOF

echo "== firewall"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

echo
echo "done. Site: https://$DOMAIN   Logs: journalctl -u tecolote -f"
echo "Point DNS for $DOMAIN at this server before Caddy can get a certificate."
