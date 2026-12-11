#!/usr/bin/env bash
# Remove Tecolote from this server completely, leaving every other site and service alone.
#   sudo /opt/tecolote/deploy/uninstall.sh --dry-run     show what would be removed
#   sudo /opt/tecolote/deploy/uninstall.sh               remove it (asks you to type SCRUB first)
#   sudo /opt/tecolote/deploy/uninstall.sh --yes         no prompt
# Options: --drop-journald   also remove the RAM-only journal setting install.sh added (see below)
# Environment: EXTRA_DOMAINS="old.example.org"   other domains whose Caddy certificates should be deleted
#
# Removes: the tecolote service and backup timer, the import line and site block in Caddy, Caddy's
# stored certificates for the site's domain, the whole /opt/tecolote tree (code, venv, .env, database,
# backups, public files; data files are shredded first), any older-layout files under /var/lib, /var/www,
# /etc, and the tecolote user. Run it only after the new site is live: the old one disappears.
# Leaves: Caddy and its other sites, Lighthouse and the watch sites, packages, and the hardening from
# harden.sh. The RAM-only journal setting stays by default (it protects the other sites too); it is renamed
# to a neutral filename so no trace of the project name remains.
# Not reachable from here: off-box backups (BACKUP_TARGET), provider snapshots, the DNS record at your
# registrar, Cloudflare, the GitHub repository. The summary at the end lists them.
set -uo pipefail

# Run from a copy in RAM: this script lives inside the tree it deletes.
if [[ ${UNINSTALL_COPY:-} != 1 ]]; then
  TMP=$(mktemp /dev/shm/uninstall.XXXXXX) && cp "$0" "$TMP" && UNINSTALL_COPY=1 exec bash "$TMP" "$@"
fi

[[ ${UNINSTALL_COPY:-} == 1 ]] && trap 'shred -u "$0" 2>/dev/null || rm -f "$0"' EXIT
DRY=0; YES=0; DROPJ=0
for a in "$@"; do
  case $a in
    --dry-run) DRY=1;;
    --yes) YES=1;;
    --drop-journald) DROPJ=1;;
    *) sed -n '2,10p' "${0}" >&2; exit 1;;
  esac
done
[[ $EUID -eq 0 ]] || { echo "run with sudo"; exit 1; }

APP=/opt/tecolote
say()  { printf '  %s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
act()  { if (( DRY )); then say "would: $*"; else say "$*"; fi; }
run()  { if (( DRY )); then return 0; else "$@"; fi; }
wipe_file() { [[ -f $1 || -L $1 ]] || return 0; act "shred $1"; run shred -u "$1" 2>/dev/null || run rm -f "$1"; }
wipe_tree() {
  [[ -e $1 ]] || return 0
  act "shred and delete $1"
  if (( ! DRY )); then
    find "$1" -type f -exec shred -u {} + 2>/dev/null
    rm -rf "$1"
  fi
}

# --- facts, read before anything is deleted ----------------------------------
DOMAINS=""
if [[ -r $APP/.env ]]; then
  PAGE=$(sed -n 's/^TECOLOTE_PAGE_URL=//p' "$APP/.env" | tr -d '"' | head -1)
  PAGE=${PAGE#https://}; PAGE=${PAGE#http://}; PAGE=${PAGE%%/*}
  [[ -n $PAGE ]] && DOMAINS="$PAGE"
  BACKUP_TARGET=$(sed -n 's/^BACKUP_TARGET=//p' "$APP/.env" | tr -d '"' | head -1)
fi
if [[ -r $APP/caddy/tecolote.caddy ]]; then
  SITE=$(awk 'NF && $1 !~ /^#/ {print $1; exit}' "$APP/caddy/tecolote.caddy")
  [[ -n $SITE && $SITE != __DOMAIN__ ]] && DOMAINS="$DOMAINS $SITE"
fi
DOMAINS=$(printf '%s\n' $DOMAINS ${EXTRA_DOMAINS:-} | grep -E '^[A-Za-z0-9.-]+$' | sort -u | tr '\n' ' ')
BACKUP_TARGET=${BACKUP_TARGET:-}

echo "Tecolote removal   mode: $([[ $DRY == 1 ]] && echo DRY-RUN || echo REAL)"
echo "  domains found: ${DOMAINS:-none}"
if (( ! DRY && ! YES )); then
  read -r -p "Type SCRUB to delete Tecolote and all it stored from this server: " ans
  [[ $ans == SCRUB ]] || { echo "cancelled"; exit 1; }
fi

# --- 1. service and timer --------------------------------------------------------
step "service and backup timer"
for u in tecolote.service tecolote-backup.timer tecolote-backup.service; do
  act "stop and disable $u"
  run systemctl disable --now "$u" >/dev/null 2>&1
done
for f in /etc/systemd/system/tecolote.service /etc/systemd/system/tecolote-backup.service /etc/systemd/system/tecolote-backup.timer \
         /etc/systemd/system/timers.target.wants/tecolote-backup.timer /etc/systemd/system/multi-user.target.wants/tecolote.service \
         /etc/cron.d/tecolote-backup; do
  [[ -e $f || -L $f ]] && { act "remove $f"; run rm -f "$f"; }
done
run systemctl daemon-reload; run systemctl reset-failed >/dev/null 2>&1

# --- 2. Caddy ----------------------------------------------------------------
step "caddy"
CF=/etc/caddy/Caddyfile
if [[ -f $CF ]] && grep -qE 'tecolote' "$CF"; then
  act "remove the tecolote import line from $CF"
  if (( ! DRY )); then
    cp -a "$CF" /dev/shm/Caddyfile.pre-uninstall          # RAM copy, used only if validation fails
    sed -i -E '/^[[:space:]]*import[[:space:]].*tecolote.*$/d' "$CF"
    if ! command -v caddy >/dev/null; then
      cp -a /dev/shm/Caddyfile.pre-uninstall "$CF"; echo "  caddy binary not found; Caddyfile left unchanged. Remove the import line by hand." >&2
    elif caddy validate --config "$CF" >/dev/null 2>&1; then
      systemctl reload caddy && say "caddy reloaded"
    else
      cp -a /dev/shm/Caddyfile.pre-uninstall "$CF"
      echo "  caddy rejected the edited file; Caddyfile restored. Remove the import line by hand, then re-run." >&2
    fi
    shred -u /dev/shm/Caddyfile.pre-uninstall 2>/dev/null
  fi
else say "no tecolote import in $CF"; fi
for f in /etc/caddy/Caddyfile.bak-tecolote-* /etc/caddy/tecolote.caddy; do [[ -e $f ]] && wipe_file "$f"; done

for root in /var/lib/caddy/.local/share/caddy /root/.local/share/caddy; do
  [[ -d $root ]] || continue
  for d in $DOMAINS; do
    for hit in $(find "$root/certificates" "$root/ocsp" -maxdepth 4 -name "$d*" 2>/dev/null); do wipe_tree "$hit"; done
  done
done

# --- 3. files ----------------------------------------------------------------
step "files"
[[ -n $BACKUP_TARGET ]] && say "NOTE off-box backups were configured: $BACKUP_TARGET (delete them there)"
for p in /var/lib/tecolote /var/www/tecolote; do wipe_tree "$p"; done
for f in /etc/tecolote.env /usr/local/bin/tecolote*; do [[ -e $f ]] && wipe_file "$f"; done
wipe_tree "$APP"

# --- 4. user -----------------------------------------------------------------
step "service user"
if id -u tecolote >/dev/null 2>&1; then act "remove user tecolote"; run userdel tecolote 2>/dev/null; fi
getent group tecolote >/dev/null && { act "remove group tecolote"; run groupdel tecolote 2>/dev/null; }

# --- 5. journal ----------------------------------------------------------------
step "journal"
J=/etc/systemd/journald.conf.d
if [[ -f $J/tecolote.conf ]]; then
  if (( DROPJ )); then act "remove $J/tecolote.conf (logs go back to disk)"; run rm -f "$J/tecolote.conf"
  else act "rename $J/tecolote.conf to $J/10-ram-logs.conf (keeps RAM-only logs)"; run mv -f "$J/tecolote.conf" "$J/10-ram-logs.conf"; fi
  run systemctl restart systemd-journald
fi
act "rotate and drop old journal entries (any mention of the service)"
run journalctl --rotate >/dev/null 2>&1; run journalctl --vacuum-time=1s >/dev/null 2>&1

# --- done ----------------------------------------------------------------------
step "check"
if (( DRY )); then say "skipped in dry-run"; else
LEFT=$(find / -xdev \( -path /proc -o -path /sys -o -path /dev -o -path /root/harden-backup-\* \) -prune -o \
        \( -iname '*tecolote*' \) -print 2>/dev/null | head -20)
if [[ -n $LEFT ]]; then say "still on disk (review):"; printf '    %s\n' $LEFT; else say "no file or directory named tecolote remains"; fi
for d in $DOMAINS; do
  hits=$(grep -rIl --exclude-dir=proc --exclude-dir=sys -F "$d" /etc /opt /var/lib/caddy /root 2>/dev/null | head -5)
  [[ -n $hits ]] && { say "domain $d still appears in:"; printf '    %s\n' $hits; }
done
fi

DNSLIST=${DOMAINS:-"the site domain"}
OFFBOX=""; [[ -n $BACKUP_TARGET ]] && OFFBOX=" ($BACKUP_TARGET)"
cat <<EOF

Remaining by hand:
  - DNS: delete the A and AAAA records for $DNSLIST at your registrar or DNS host.
  - Off-box backups$OFFBOX, provider snapshots of this server, and any Cloudflare project or R2 bucket.
  - GitHub: the repository and any deploy key that pointed at this server.
  - Shell history of this session: log out; harden.sh's hourly job empties it.
  - Shredding is not guaranteed on SSDs or VPS disks; only disk encryption (or destroying the disk) covers that.
EOF
