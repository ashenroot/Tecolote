#!/usr/bin/env bash
# Nightly SQLite backup. Keeps 14 local copies; copies off-box if BACKUP_TARGET is set
# in /etc/tecolote.env (any rsync destination, e.g. user@host:/backups/tecolote/).
set -euo pipefail
set -a; [[ -r /etc/tecolote.env ]] && . /etc/tecolote.env; set +a

DB="${TECOLOTE_DB:-/var/lib/tecolote/tecolote.db}"
DIR="$(dirname "$DB")/backups"
OUT="$DIR/tecolote-$(date -u +%Y%m%d).db"

mkdir -p "$DIR"
sqlite3 "$DB" ".backup '$OUT'"
gzip -f "$OUT"
ls -1t "$DIR"/tecolote-*.db.gz | tail -n +15 | xargs -r rm --

if [[ -n "${BACKUP_TARGET:-}" ]]; then
  rsync -a "$OUT.gz" "$BACKUP_TARGET"
fi
echo "$(date -u +%FT%TZ) backup ok: $OUT.gz"
