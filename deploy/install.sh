#!/usr/bin/env bash
# Installs Tecolote as a systemd service on an existing Ubuntu server.
# Everything lives in /opt/tecolote (code, venv, .env, data/, public/, caddy/). Outside it
# there are only: the service user, symlinks to the systemd units, and (with DOMAIN) one
# `import` line in your Caddyfile.
#
#   cd /opt/tecolote && sudo DOMAIN=tecolote.example.org ./deploy/install.sh   # page served here
#   cd /opt/tecolote && sudo ./deploy/install.sh                               # collector only (Cloudflare, see README)
#
# Never edits ufw or other services. Safe to re-run.
set -euo pipefail

APP_USER=tecolote
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="$APP_DIR/data"
WEB_DIR="$APP_DIR/public"
ENV_FILE="$APP_DIR/.env"
DOMAIN="${DOMAIN:-}"

[[ $EUID -eq 0 ]] || { echo "run as root"; exit 1; }
[[ $APP_DIR == /opt/tecolote ]] || { echo "this checkout must live at /opt/tecolote (it is at $APP_DIR)"; exit 1; }

put_env() {  # put_env KEY VALUE: replace the line or append it
  local tmp; tmp="$(mktemp)"
  grep -v "^$1=" "$ENV_FILE" > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > "$ENV_FILE"; rm -f "$tmp"
}

echo "== packages"
apt-get update -q
apt-get install -y -q python3 python3-venv sqlite3 rsync

echo "== user and directories"
if id -u "$APP_USER" >/dev/null 2>&1; then usermod -d "$DATA_DIR" "$APP_USER"
else useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin "$APP_USER"; fi
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$DATA_DIR" "$DATA_DIR/backups"
chown -R "$APP_USER":"$APP_USER" "$DATA_DIR"   # files copied in by a root-run migration
if getent group caddy >/dev/null; then WEB_GROUP=caddy; else WEB_GROUP="$APP_USER"; fi
install -d -o "$APP_USER" -g "$WEB_GROUP" -m 755 "$WEB_DIR"
chmod 755 "$APP_DIR"

echo "== python environment"
python3 -m venv "$APP_DIR/.venv"
"$APP_DIR/.venv/bin/pip" install -q --upgrade pip
"$APP_DIR/.venv/bin/pip" install -q -e "$APP_DIR"
chmod +x "$APP_DIR/bin/tecolote" "$APP_DIR/deploy/backup.sh"

echo "== environment"
if [[ ! -f $ENV_FILE ]]; then
  cp "$APP_DIR/.env.example" "$ENV_FILE"
  echo "   created $ENV_FILE  (edit it: user agent, optional API key, ntfy)"
fi
chown root:"$APP_USER" "$ENV_FILE"; chmod 640 "$ENV_FILE"
put_env TECOLOTE_DB "$DATA_DIR/tecolote.db"
put_env TECOLOTE_PUBLIC_DIR "$WEB_DIR"
put_env TECOLOTE_CONFIG_DIR "$APP_DIR/config"
[[ -n $DOMAIN ]] && put_env TECOLOTE_PAGE_URL "https://$DOMAIN"

echo "== validate config"
"$APP_DIR/bin/tecolote" check-config

if [[ -n $DOMAIN ]]; then
  echo "== page files"
  rsync -a --exclude data.json --exclude config.js "$APP_DIR/web/" "$WEB_DIR/"
  [[ -f $WEB_DIR/config.js ]] || cp "$APP_DIR/web/config.js" "$WEB_DIR/config.js"
  HOTLINE="$(sed -n 's/^TECOLOTE_HOTLINE=//p' "$ENV_FILE" | tr -d '"' | head -1)"
  if [[ -n $HOTLINE ]]; then
    python3 - "$WEB_DIR/index.html" "$HOTLINE" <<'PY'
import sys, pathlib
p = pathlib.Path(sys.argv[1]); p.write_text(p.read_text().replace("[NÚMERO DE LÍNEA]", sys.argv[2]))
PY
  fi
  chown -R "$APP_USER":"$WEB_GROUP" "$WEB_DIR"
fi

echo "== log retention (RAM only, erased hourly)"
if [[ ${TECOLOTE_KEEP_LOGS:-} == 1 ]]; then
  echo "   skipped (TECOLOTE_KEEP_LOGS=1)"
else
  install -d -m 755 /etc/systemd/journald.conf.d
  install -m 644 "$APP_DIR/deploy/journald-tecolote.conf" /etc/systemd/journald.conf.d/tecolote.conf
  systemctl restart systemd-journald
  journalctl --rotate >/dev/null 2>&1 || true
  journalctl --vacuum-time=1s >/dev/null 2>&1 || true   # drop any older logs already on disk
fi

echo "== systemd (units stay in $APP_DIR/deploy, linked into systemd)"
for u in tecolote.service tecolote-backup.service tecolote-backup.timer; do
  [[ -e /etc/systemd/system/$u && ! -L /etc/systemd/system/$u ]] && rm -f "/etc/systemd/system/$u"
  systemctl link "$APP_DIR/deploy/$u" >/dev/null
done
systemctl daemon-reload
systemctl enable --now tecolote-backup.timer >/dev/null
systemctl enable tecolote >/dev/null
systemctl restart tecolote

if [[ -n $DOMAIN ]]; then
  echo "== caddy site block"
  install -d -m 755 "$APP_DIR/caddy"
  sed "s/__DOMAIN__/$DOMAIN/g" "$APP_DIR/deploy/selfhost/Caddyfile" > "$APP_DIR/caddy/tecolote.caddy"
  chmod 644 "$APP_DIR/caddy/tecolote.caddy"
  IMPORT="import $APP_DIR/caddy/tecolote.caddy"
  CADDYFILE=/etc/caddy/Caddyfile
  if [[ ${CADDY_IMPORT:-} == auto ]] && ! grep -qsF "$IMPORT" "$CADDYFILE"; then
    cp "$CADDYFILE" "$CADDYFILE.bak-tecolote-$(date +%s)"
    printf '\n%s\n' "$IMPORT" >> "$CADDYFILE"
    if ! caddy validate --config "$CADDYFILE" >/dev/null 2>&1; then
      cp "$(ls -t "$CADDYFILE".bak-tecolote-* | head -1)" "$CADDYFILE"
      echo "   Caddy rejected the config; your Caddyfile was restored. Error:"
      caddy validate --config "$CADDYFILE" 2>&1 | tail -5 || true
      exit 1
    fi
  fi
  if grep -qsF "$IMPORT" "$CADDYFILE"; then
    caddy validate --config "$CADDYFILE" >/dev/null && systemctl reload caddy
  else
    echo "   add this line to $CADDYFILE, then run: caddy validate --config $CADDYFILE && systemctl reload caddy"
    echo "       $IMPORT"
  fi
  echo "   DNS: point $DOMAIN at this server so Caddy can get a certificate."
fi

echo
echo "done. Check on it: sudo $APP_DIR/bin/tecolote status     Logs: journalctl -u tecolote -f"
