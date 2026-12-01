#!/usr/bin/env bash
# Installs the Tecolote collector as a systemd service on an existing Ubuntu server.
# Run as root from the repo checkout:   sudo ./deploy/install.sh
# It does not touch Caddy, ufw or any other service, and opens no ports: the page is
# hosted on Cloudflare Pages and data.json is uploaded to R2 (see README).
# Safe to re-run: it updates code, venv and unit in place.
set -euo pipefail

APP_USER=tecolote
APP_DIR=/opt/tecolote
DATA_DIR=/var/lib/tecolote
ENV_FILE=/etc/tecolote.env
SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)"

[[ $EUID -eq 0 ]] || { echo "run as root"; exit 1; }

echo "== packages"
apt-get update -q
apt-get install -y -q python3 python3-venv sqlite3 rsync

echo "== user and directories"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$DATA_DIR" "$DATA_DIR/backups"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$DATA_DIR/public"
install -d -m 755 "$APP_DIR"

echo "== code"
rsync -a --delete --exclude .git --exclude .venv --exclude var --exclude .env \
  --exclude 'web/data.json' "$SRC_DIR/" "$APP_DIR/"
python3 -m venv "$APP_DIR/.venv"
"$APP_DIR/.venv/bin/pip" install -q --upgrade pip
"$APP_DIR/.venv/bin/pip" install -q "$APP_DIR"

echo "== environment"
if [[ ! -f $ENV_FILE ]]; then
  install -m 600 -o root -g "$APP_USER" "$APP_DIR/.env.example" "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  echo "   created $ENV_FILE  (edit it: user agent, R2 keys, optional API key, ntfy)"
fi

echo "== validate config"
sudo -u "$APP_USER" bash -c "set -a; . '$ENV_FILE'; set +a; '$APP_DIR/.venv/bin/tecolote' check-config"

echo "== systemd"
install -m 644 "$APP_DIR/deploy/tecolote.service" /etc/systemd/system/tecolote.service
systemctl daemon-reload
systemctl enable --now tecolote
systemctl restart tecolote

echo "== nightly backup"
install -m 755 "$APP_DIR/deploy/backup.sh" /usr/local/bin/tecolote-backup
cat > /etc/cron.d/tecolote-backup <<EOF
17 3 * * * $APP_USER /usr/local/bin/tecolote-backup >> $DATA_DIR/backups/backup.log 2>&1
EOF

echo
echo "done. Logs: journalctl -u tecolote -f"
echo "Next: fill in /etc/tecolote.env (R2_* keys), then: systemctl restart tecolote"
