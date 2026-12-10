#!/usr/bin/env bash
# Installs Tecolote as a systemd service on an existing Ubuntu server.
# Run as root from the repo checkout.
#
#   sudo DOMAIN=tecolote.example.org ./deploy/install.sh   # serve the page from this server
#   sudo ./deploy/install.sh                               # collector only (page on Cloudflare, see README)
#
# It never edits your Caddyfile, and never touches ufw or other services. With DOMAIN
# set it writes /etc/caddy/tecolote.caddy and tells you the one line to add to import it.
# Safe to re-run: it updates code, venv, unit and site in place.
set -euo pipefail

APP_USER=tecolote
APP_DIR=/opt/tecolote
DATA_DIR=/var/lib/tecolote
ENV_FILE=/etc/tecolote.env
WEB_DIR=/var/www/tecolote
DOMAIN="${DOMAIN:-}"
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

if [[ -n $DOMAIN ]]; then
  echo "== site files"
  getent group caddy >/dev/null || { echo "no caddy group: is Caddy installed?"; exit 1; }
  install -d -o "$APP_USER" -g caddy -m 755 "$WEB_DIR"
  rsync -a --exclude data.json "$APP_DIR/web/" "$WEB_DIR/"
  chown -R "$APP_USER":caddy "$WEB_DIR"
fi

echo "== environment"
if [[ ! -f $ENV_FILE ]]; then
  install -m 600 -o root -g "$APP_USER" "$APP_DIR/.env.example" "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  echo "   created $ENV_FILE  (edit it: user agent, optional API key, ntfy)"
fi
if [[ -n $DOMAIN ]]; then
  sed -i "s#^TECOLOTE_PUBLIC_DIR=.*#TECOLOTE_PUBLIC_DIR=$WEB_DIR#; s#^TECOLOTE_PAGE_URL=.*#TECOLOTE_PAGE_URL=https://$DOMAIN#" "$ENV_FILE"
fi

echo "== validate config"
sudo -u "$APP_USER" bash -c "set -a; . '$ENV_FILE'; set +a; '$APP_DIR/.venv/bin/tecolote' check-config"

echo "== command wrapper"
cat > /usr/local/bin/tecolote <<WRAP
#!/usr/bin/env bash
# Runs the tecolote CLI as the service user with the service environment.
exec sudo -u $APP_USER bash -c 'set -a; . $ENV_FILE; set +a; exec $APP_DIR/.venv/bin/tecolote "\$@"' tecolote "\$@"
WRAP
chmod 755 /usr/local/bin/tecolote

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

if [[ -n $DOMAIN ]]; then
  HOTLINE="$(sed -n 's/^TECOLOTE_HOTLINE=//p' "$ENV_FILE" | tr -d '"' | head -1)"
  if [[ -n $HOTLINE && -f $WEB_DIR/index.html ]]; then
    echo "== hotline number"
    python3 - "$WEB_DIR/index.html" "$HOTLINE" <<'PY'
import sys, pathlib
p = pathlib.Path(sys.argv[1]); p.write_text(p.read_text().replace("[NÚMERO DE LÍNEA]", sys.argv[2]))
PY
  fi
  echo "== caddy site block"
  sed "s/__DOMAIN__/$DOMAIN/g" "$APP_DIR/deploy/selfhost/Caddyfile" > /etc/caddy/tecolote.caddy
  IMPORT="import /etc/caddy/tecolote.caddy"
  if [[ ${CADDY_IMPORT:-} == auto ]] && ! grep -qsF "$IMPORT" /etc/caddy/Caddyfile; then
    cp /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.bak-tecolote-$(date +%s)"
    printf '\n%s\n' "$IMPORT" >> /etc/caddy/Caddyfile
    if ! caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1; then
      cp "$(ls -t /etc/caddy/Caddyfile.bak-tecolote-* | head -1)" /etc/caddy/Caddyfile
      echo "   Caddy rejected the config; your Caddyfile was restored. Error:"
      caddy validate --config /etc/caddy/Caddyfile 2>&1 | tail -5 || true
      exit 1
    fi
  fi
  if grep -qsF "$IMPORT" /etc/caddy/Caddyfile; then
    caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
  else
    echo "   add this line to /etc/caddy/Caddyfile, then run: caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy"
    echo "       import /etc/caddy/tecolote.caddy"
  fi
  echo "   DNS: point $DOMAIN at this server so Caddy can get a certificate."
fi

echo
echo "done. Check on it any time with: sudo tecolote status     Logs: journalctl -u tecolote -f"
echo "Next: edit $ENV_FILE, then: systemctl restart tecolote"
