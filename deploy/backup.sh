#!/usr/bin/env bash
# Nightly SQLite backup (run by tecolote-backup.timer). Keeps 14 local copies in
# /opt/tecolote/data/backups; copies off-box if BACKUP_TARGET is set in /opt/tecolote/.env
# (any rsync destination, e.g. user@host:/backups/tecolote/).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
set -a; [[ -r $ROOT/.env ]] && . "$ROOT/.env"; set +a

DB="${TECOLOTE_DB:-$ROOT/data/tecolote.db}"
DIR="$(dirname "$DB")/backups"
OUT="$DIR/tecolote-$(date -u +%Y%m%d).db"

mkdir -p "$DIR"
sqlite3 "$DB" ".backup '$OUT'"
# Backups keep aggregates and alerts only: raw events (URLs, headlines) never leave the live database.
sqlite3 "$OUT" "PRAGMA secure_delete=ON; DELETE FROM events; VACUUM;"
gzip -f "$OUT"
ls -1t "$DIR"/tecolote-*.db.gz | tail -n +15 | xargs -r rm --

if [[ -n "${BACKUP_TARGET:-}" ]]; then
  rsync -a "$OUT.gz" "$BACKUP_TARGET"
fi
echo "backup ok: $OUT.gz"
