#!/usr/bin/env bash
# Remove everything on this server that could identify what was read or collected.
#   sudo /opt/tecolote/deploy/scrub.sh          scrub now (keeps the site running)
#   sudo /opt/tecolote/deploy/scrub.sh --all    also delete ALL stored events and alerts
# What it does: deletes old backups (they may predate the scrubbed-backup change), empties the
# SQLite WAL, rewrites the database without free pages, and clears the journal for the
# tecolote and caddy units. It cannot reach off-box copies (BACKUP_TARGET) or other
# users' files, and it cannot guarantee overwrite on SSDs or VPS snapshots: use full-disk
# encryption for that.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "run with sudo"; exit 1; }
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
set -a; [[ -r $ROOT/.env ]] && . "$ROOT/.env"; set +a
DB="${TECOLOTE_DB:-$ROOT/data/tecolote.db}"

systemctl stop tecolote
trap 'systemctl start tecolote' EXIT

find "$(dirname "$DB")/backups" -type f -name 'tecolote-*' -exec shred -u {} + 2>/dev/null || true
if [[ ${1:-} == --all ]]; then
  sqlite3 "$DB" "PRAGMA secure_delete=ON; DELETE FROM events; DELETE FROM alerts;"
else
  sqlite3 "$DB" "PRAGMA secure_delete=ON; DELETE FROM events WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%SZ','now');"
fi
sqlite3 "$DB" "PRAGMA wal_checkpoint(TRUNCATE); VACUUM;"
chown tecolote:tecolote "$DB"* 2>/dev/null || true

for u in tecolote caddy; do
  journalctl --rotate -u "$u" >/dev/null 2>&1 || true
  journalctl --vacuum-time=1s -u "$u" >/dev/null 2>&1 || true
done
journalctl --rotate && journalctl --vacuum-time=1s >/dev/null 2>&1 || true
echo "scrubbed. Off-box backups (BACKUP_TARGET) and provider snapshots must be removed separately."
