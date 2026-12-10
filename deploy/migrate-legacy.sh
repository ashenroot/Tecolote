#!/usr/bin/env bash
# One-time move of an older Tecolote layout into /opt/tecolote. Called by setup.sh; safe
# to run directly. Does nothing if there is no old install or it was already migrated.
# It copies, then removes only the old unit/cron/wrapper/snippet files. The old data
# directories are left for you to delete once you have checked the new install.
set -euo pipefail
ROOT="${ROOT:-/opt/tecolote}"
OLD_DATA="${OLD_DATA:-/var/lib/tecolote}"
OLD_WEB="${OLD_WEB:-/var/www/tecolote}"
OLD_ENV="${OLD_ENV:-/etc/tecolote.env}"
OLD_SNIPPET="${OLD_SNIPPET:-/etc/caddy/tecolote.caddy}"
CADDYFILE="${CADDYFILE:-/etc/caddy/Caddyfile}"
OLD_UNIT="${OLD_UNIT:-/etc/systemd/system/tecolote.service}"
OLD_CRON="${OLD_CRON:-/etc/cron.d/tecolote-backup}"
OLD_BIN="${OLD_BIN:-/usr/local/bin}"

[[ -f $OLD_ENV || -f $OLD_DATA/tecolote.db ]] || exit 0
[[ -f $ROOT/.env ]] && exit 0

echo "== migrating the older layout into $ROOT"
systemctl stop tecolote 2>/dev/null || true
mkdir -p "$ROOT/data"

if [[ -f $OLD_DATA/tecolote.db ]]; then
  if command -v sqlite3 >/dev/null; then
    sqlite3 "$OLD_DATA/tecolote.db" ".backup '$ROOT/data/tecolote.db'"
  else   # service is stopped, so copying the file set is safe
    for f in tecolote.db tecolote.db-wal tecolote.db-shm; do
      [[ -f $OLD_DATA/$f ]] && cp -a "$OLD_DATA/$f" "$ROOT/data/$f"
    done
  fi
  echo "   database copied"
fi
[[ -d $OLD_DATA/backups ]] && cp -a "$OLD_DATA/backups" "$ROOT/data/" && echo "   backups copied"
if [[ -f $OLD_ENV ]]; then
  install -m 640 "$OLD_ENV" "$ROOT/.env"
  echo "   settings copied to $ROOT/.env"
fi

# The service user must own what was copied (it cannot write a root-owned database).
id -u tecolote >/dev/null 2>&1 && chown -R tecolote:tecolote "$ROOT/data" || true

# Point Caddy at the new snippet location.
if [[ -f $CADDYFILE ]] && grep -qF "import $OLD_SNIPPET" "$CADDYFILE"; then
  cp "$CADDYFILE" "$CADDYFILE.bak-tecolote-migrate-$(date +%s)"
  sed -i "s#import $OLD_SNIPPET#import $ROOT/caddy/tecolote.caddy#" "$CADDYFILE"
  echo "   Caddyfile import updated (backup saved next to it)"
fi

# Remove the old scattered files (individual files only).
rm -f "$OLD_UNIT" "$OLD_CRON" "$OLD_SNIPPET" "$OLD_BIN/tecolote" "$OLD_BIN/tecolote-backup"
command -v systemctl >/dev/null && systemctl daemon-reload || true

cat <<MSG
   Old files removed: systemd unit, cron job, /usr/local/bin wrappers, caddy snippet.
   Left in place for you to delete after checking the new install:
     $OLD_DATA   $OLD_WEB   $OLD_ENV   and any /opt/tecolote.legacy-* directory
MSG
