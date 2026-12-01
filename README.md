# Tecolote

Georgia county-level awareness of immigration enforcement activity, for immigrant families. Fully automated (no crowd input), bilingual (ES/EN), single-VPS install.

Tecolote polls public sources, keeps only items that describe enforcement activity in a Georgia county, fuses them into a per-county level (Bajo / Moderado / Elevado / Alto), and publishes a static page plus optional ntfy push alerts. Alerts are drafted automatically and sent only after a human approves them.

## How it works

```
collectors (RSS today) → classify (keywords, optional LLM) → geo-resolve to county FIPS
   → events table (raw, expires in 72h) → fusion (per-class decay, corroboration rules)
   → web/data.json + county_daily aggregates → draft alerts → human approve → ntfy
```

- **Source classes** (`config/sources.yaml`) have a weight, a role and a decay time constant. *Starters* (official, aircraft, news, consulate, civic, social) can raise a level on their own. *Corroborators* (calls, roads) count only when a starter is present. *Amplifiers* (volume) add a small confidence boost.
- **Levels:** 0 = nothing; 1 = one class; 2 = two classes; 3 = three or more, or official plus one other.
- **Echo control:** syndicated copies of the same story (same normalized title) count once.
- **Geo:** county names need a qualifier ("Gwinnett County", "condado de Hall"). Names shared with other states (Columbus, Athens and similar) need a Georgia cue. Outlet names in titles are stripped before resolving, so a "Telemundo Atlanta" story about Boston does not land in Fulton.
- **Privacy:** raw events (URLs, snippets) are deleted after 72 hours. Only daily per-county aggregates are kept. The public JSON has no URLs or snippets. Caddy keeps no access logs.

## Deployment

Two parts:

- **Collector** (this repo's Python service) runs on any Ubuntu server as a systemd unit. It opens no ports and does not touch Caddy, ufw or other services, so it can share a server with other software.
- **Page** is static and hosted on Cloudflare Pages (free). After each publish (every 5 minutes) the collector uploads `data.json` to a Cloudflare R2 bucket, and the page reads it from there. If the server goes down, the page stays up and shows a staleness warning after 20 minutes.

### 1. Cloudflare (once)

1. **R2 bucket:** create `tecolote-data`. Under Settings, connect a custom domain such as `data.example.org` (public access). Use the custom domain, not the `r2.dev` URL.
2. **CORS** on the bucket (Settings > CORS policy), with your page's origin:
   ```json
   [{"AllowedOrigins": ["https://tecolote.example.org"], "AllowedMethods": ["GET"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 300}]
   ```
3. **API token:** R2 > Manage API tokens > Create, permission *Object Read & Write*, restricted to this bucket. Note the access key ID, secret, and your account ID.
4. **Page:** run `DATA_URL=https://data.example.org/data.json deploy/build-pages.sh`, then in Workers & Pages > Create > Pages > *Upload assets*, upload `tecolote-pages.zip` (or the `dist/` folder). Add your custom domain. Re-upload only when the page itself changes.
5. **Privacy:** leave Web Analytics off for both the Pages project and the zone. Tecolote keeps no logs; Cloudflare's own edge logs are outside its control.

### 2. Server

```bash
git clone https://github.com/ashenroot/Tecolote /opt/tecolote-src && cd /opt/tecolote-src
sudo ./deploy/install.sh
sudoedit /etc/tecolote.env     # user agent, TECOLOTE_PAGE_URL, R2_* values, optional ANTHROPIC_API_KEY, NTFY_*
sudo systemctl restart tecolote
journalctl -u tecolote -f      # look for "uploaded data.json to r2://..."
```

The installer creates the `tecolote` user, `/opt/tecolote` (code and venv), `/var/lib/tecolote` (SQLite, backups), the systemd unit and a nightly backup cron (03:17). Re-run it to update. Without `R2_*` set, the service still runs and writes only the local file.

Self-hosting the page with Caddy instead is possible: see `deploy/selfhost/Caddyfile`.

## Local development

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -e '.[dev]'
pytest
tecolote check-config
TECOLOTE_DB=./var/dev.db tecolote once     # one pass of every job; writes web/data.json
python3 -m http.server -d web 8000
```

## CLI

| Command | Purpose |
|---|---|
| `tecolote run` | scheduler loop (what systemd runs) |
| `tecolote once` | run every job once |
| `tecolote publish` | rebuild `data.json` now |
| `tecolote purge` | delete expired raw events |
| `tecolote check-config` | validate `config/` |
| `tecolote alerts` | list pending alert drafts |
| `tecolote approve ID` / `reject ID` | send or discard a draft |
| `tecolote probe URL... [--georgia-only] [--items] [--llm]` | check a candidate feed before adding it |
| `tecolote probe --configured` | re-check every feed in `sources.yaml` |

## Checking a feed

`tecolote probe` fetches a feed and grades it without touching the database. It checks HTTP status and speed, conditional GET (whether a repeat request returns 304), parse errors, how many items have dates, how fresh the newest item is, summary length (to catch title-only or paywalled feeds), and how many fresh items pass the classifier and land in a Georgia county. `--items` lists each fresh item with `+` (placed), `?` (relevant but no county) or `-` (rejected). It exits 1 if any feed fails, so it can be run from cron. Classification is rules-only unless you pass `--llm`.

```
$ tecolote probe https://example.com/feed/ --georgia-only --items
```

## Configuration

| File | Contents |
|---|---|
| `config/sources.yaml` | source classes, scoring, feed list |
| `config/keywords.yaml` | prefilter, event types, exclusions, hedge words |
| `config/counties.yaml` | metro Atlanta set, 287(g) counties |
| `config/places.yaml` | city → county map (Georgia-only and shared names) |
| `config/ga_counties.csv` | all 159 counties with FIPS |
| `/etc/tecolote.env` | secrets and paths (see `.env.example`) |

## Push alerts (ntfy)

Topics are per county: `<NTFY_TOPIC_PREFIX>-<fips>`, e.g. `ga-13135` for Gwinnett.

1. Use ntfy.sh, or self-host on the same VPS ([docs.ntfy.sh/install](https://docs.ntfy.sh/install/)) and use your existing reverse proxy (an example block is in `deploy/selfhost/Caddyfile`).
2. If self-hosting, set `auth-default-access: read-only` so anyone can subscribe but only you can publish. Create a user and token: `ntfy user add --role=admin tecolote` then `ntfy token add tecolote`.
3. Put `NTFY_BASE_URL` and `NTFY_TOKEN` in `/etc/tecolote.env`.
4. Review drafts with `tecolote alerts` and send with `tecolote approve ID`.

## Backup and restore

Nightly `sqlite3 .backup` to `/var/lib/tecolote/backups` (14 kept). Set `BACKUP_TARGET` for an off-box rsync copy.

To restore on a new VPS: run the server steps, `systemctl stop tecolote`, `gunzip` the latest backup to `/var/lib/tecolote/tecolote.db` (owned by `tecolote`), then `systemctl start tecolote`.

## Before going live

- [ ] Run `tecolote probe --configured --items` and verify the Google News query results and add local Spanish-language outlets (placeholders marked `VERIFY` in `sources.yaml`).
- [ ] Update the 287(g) list from ice.gov/identify-and-arrest/287g (the current list is incomplete).
- [ ] Fill in the hotline number placeholder `[NÚMERO DE LÍNEA]` in `web/index.html`, then rebuild and re-upload the page.
- [ ] Set a real `TECOLOTE_USER_AGENT` with contact info.

## Roadmap

- **M0–M1 (done):** scaffold, RSS collectors, classify, geo, fusion, static page, alert drafts, deploy.
- **M2:** Bluesky and other social search (social class).
- **M3:** aircraft (FlightRadar24 or similar API), consulate and civic-org feeds.
- **M4:** corroborators: 511 GA road events, scanner/calls metadata.
- **M5:** official sources: ICE newsroom and DHS releases.
- **M6:** outreach to iceout.org about a data partnership (not scraped).
