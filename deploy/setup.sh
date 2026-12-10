#!/usr/bin/env bash
# One-command setup for a server that already runs Caddy.
#   sudo ./deploy/setup.sh        (from any checkout; it moves itself to /opt/tecolote)
# Asks a few questions, then installs, configures, adds the Caddy import (with a backup
# and automatic rollback if Caddy rejects it), restarts, and checks that it works.
# Everything ends up in /opt/tecolote. An older install (/var/lib, /var/www, /etc) is
# migrated automatically. Safe to re-run: it remembers earlier answers in /opt/tecolote/.env.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "run with sudo"; exit 1; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ROOT=/opt/tecolote

if [[ $HERE != "$ROOT" ]]; then
  if [[ -e $ROOT/.git ]]; then
    echo "A checkout already exists at $ROOT. Run:  cd $ROOT && sudo ./deploy/setup.sh"; exit 1
  fi
  echo "== moving this checkout to $ROOT"
  systemctl stop tecolote 2>/dev/null || true
  [[ -e $ROOT ]] && mv "$ROOT" "$ROOT.legacy-$(date +%s)"
  mv "$HERE" "$ROOT"
  exec "$ROOT/deploy/setup.sh" "$@"
fi
cd "$ROOT"
ENV_FILE="$ROOT/.env"

./deploy/migrate-legacy.sh

getenv() { sed -n "s/^$1=//p" "$ENV_FILE" 2>/dev/null | tr -d '"' | head -1; }
setenv() {  # setenv KEY VALUE  (value may contain anything except newlines)
  local tmp; tmp="$(mktemp)"
  grep -v "^$1=" "$ENV_FILE" > "$tmp" || true
  printf '%s="%s"\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > "$ENV_FILE"; rm -f "$tmp"
}
ask() {  # ask "Prompt" default -> answer on stdout
  local a; read -r -p "$1${2:+ [$2]}: " a </dev/tty; echo "${a:-$2}"
}

if [[ -d .git ]]; then
  echo "== updating checkout"; git -c safe.directory='*' pull -q --ff-only || echo "   (could not update; using current files)"
fi

echo
DOMAIN="$(ask 'Domain for the page (DNS must point at this server)' "$(getenv TECOLOTE_PAGE_URL | sed 's#https://##')")"
[[ -n $DOMAIN ]] || { echo "domain is required"; exit 1; }
CONTACT="$(ask 'Contact email or URL, sent to news sites in the User-Agent' "$(getenv TECOLOTE_CONTACT)")"
HOTLINE="$(ask 'Rapid-response hotline number shown on the page' "$(getenv TECOLOTE_HOTLINE)")"
read -r -s -p "Anthropic API key for the LLM classifier (Enter to skip): " APIKEY </dev/tty; echo

getent hosts "$DOMAIN" >/dev/null || echo "WARNING: $DOMAIN does not resolve yet; Caddy cannot get a certificate until DNS points here."

# First install creates /opt/tecolote/.env and the tecolote user; answers are written after.
DOMAIN="$DOMAIN" CADDY_IMPORT=auto ./deploy/install.sh

setenv TECOLOTE_CONTACT "$CONTACT"
setenv TECOLOTE_USER_AGENT "tecolote/0.1 (+${CONTACT:-https://$DOMAIN})"
[[ -n $HOTLINE ]] && setenv TECOLOTE_HOTLINE "$HOTLINE"
[[ -n $APIKEY ]] && setenv ANTHROPIC_API_KEY "$APIKEY"

# Second pass applies the hotline number to the page and restarts with the final settings.
DOMAIN="$DOMAIN" CADDY_IMPORT=auto ./deploy/install.sh >/dev/null

echo "== checks"
sleep 3
systemctl is-active --quiet tecolote && echo "   service: running" || { echo "   service: NOT running"; journalctl -u tecolote -n 15 --no-pager; exit 1; }
./bin/tecolote publish || true
[[ -f /opt/tecolote/public/data.json ]] && echo "   data.json: written" || echo "   data.json: missing"
if curl -fsS -o /dev/null --max-time 15 "https://$DOMAIN/data.json"; then echo "   https://$DOMAIN/data.json: reachable"
else echo "   https://$DOMAIN: not reachable yet (DNS or certificate still pending; try again in a few minutes)"; fi
grep -q "NÚMERO DE LÍNEA" /opt/tecolote/public/index.html && echo "   WARNING: hotline placeholder still on the page (re-run and enter a number)"
[[ -n $APIKEY || -n $(getenv ANTHROPIC_API_KEY) ]] && echo "   LLM classifier: on" || echo "   LLM classifier: off (rules only)"
echo
echo "Done. Page: https://$DOMAIN    Check on it: sudo /opt/tecolote/bin/tecolote status    Logs: journalctl -u tecolote -f"
echo "Alerts stay as drafts until approved: tecolote alerts / tecolote approve ID"
