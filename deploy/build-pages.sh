#!/usr/bin/env bash
# Build dist/ for Cloudflare Pages (direct upload). Run from anywhere with bash.
#   DATA_URL=https://data.example.org/data.json ./deploy/build-pages.sh
# Then upload dist/ in the Cloudflare dashboard: Workers & Pages > Create > Pages >
# Upload assets (drag the folder or its zip). Re-run and re-upload only when the
# page itself changes; data.json updates come from the server through R2.
set -euo pipefail
DATA_URL="${DATA_URL:?set DATA_URL=https://data.example.org/data.json}"
SRC="$(cd "$(dirname "$0")/.." && pwd)/web"
OUT="$(cd "$(dirname "$0")/.." && pwd)/dist"
ORIGIN="$(printf '%s' "$DATA_URL" | sed -E 's#^(https?://[^/]+).*#\1#')"

rm -rf "$OUT"; mkdir -p "$OUT"
cp "$SRC"/index.html "$SRC"/styles.css "$SRC"/app.js "$SRC"/resources.js "$SRC"/help.js "$SRC"/security.js "$SRC"/privacy.js "$SRC"/privacidad.html "$SRC"/privacidad.js "$SRC"/seguridad.html "$SRC"/seguridad.js "$SRC"/counties.json "$OUT"/
printf 'window.TECOLOTE_DATA_URL = "%s";\nwindow.TECOLOTE_NTFY_URL = "https://ntfy.sh";\n' "$DATA_URL" > "$OUT/config.js"
cat > "$OUT/_headers" <<HDR
/*
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Permissions-Policy: geolocation=(), camera=(), microphone=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' $ORIGIN; img-src 'self' data:; frame-ancestors 'none'
HDR
(cd "$OUT" && zip -qr ../tecolote-pages.zip . 2>/dev/null) && echo "zip: tecolote-pages.zip" || true
echo "built $OUT (data from $DATA_URL)"
