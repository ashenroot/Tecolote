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
- **Privacy:** raw events (URLs, snippets) are deleted after 72 hours. Only daily per-county aggregates are kept. The public JSON has no snippets or handles. Signals from sources marked `link: true` in `config/sources.yaml` (public articles and statements) carry a link to the article or statement; raw data feeds never do; social, call and traffic signals never do, and links disappear with the event at 72 hours. The Caddy site block discards access logs. `web/privacy.js` holds the public privacy policy text; keep it in step with this section.

## Deployment

Tecolote runs as one systemd service on an Ubuntu server. It opens no ports of its own, never edits your Caddyfile, and does not touch ufw or other services, so it can share a server with other software.

### Option A: this server serves the page (default)

Needs Caddy already installed and a domain whose DNS points at the server.

```bash
git clone https://github.com/ashenroot/Tecolote /opt/tecolote && cd /opt/tecolote
sudo ./deploy/setup.sh
```

`setup.sh` asks for the domain, a contact address for the User-Agent, the hotline number and an optional Anthropic API key. It then installs, adds `import /opt/tecolote/caddy/tecolote.caddy` to your Caddyfile (after saving a backup, and restoring it if Caddy rejects the result), restarts the service and checks that it works. Re-run it any time to update or change answers. For a manual install, run `sudo DOMAIN=... ./deploy/install.sh` from `/opt/tecolote` and add the import line yourself. The checkout must live at `/opt/tecolote`; if you cloned elsewhere, `setup.sh` moves it there, and it migrates an older install that used `/var/lib`, `/var/www` and `/etc` (it leaves the old data directories for you to delete).

The Caddy block serves `/opt/tecolote/public`, sets a strict CSP, marks `data.json` no-store, and discards access logs for this site even if your Caddyfile logs globally.

Everything lives in `/opt/tecolote`:

| Path | Contents |
|---|---|
| `.env` | settings and secrets (not in git) |
| `data/` | SQLite database and `backups/` |
| `public/` | the served page and `data.json` |
| `caddy/` | the generated site block |
| `.venv/` | Python environment |

Outside it there are only the `tecolote` system user, links to three systemd units (service, backup service, backup timer at 03:17), and the one `import` line in your Caddyfile. Re-run `setup.sh` to update.

Check on it: `sudo /opt/tecolote/bin/tecolote status`.

### Option B: page on Cloudflare Pages, data in R2 (more resilient)

Run the installer without `DOMAIN`. After each publish the collector uploads `data.json` to an R2 bucket and the page reads it from there, so the page stays up if the server goes down.

1. **R2 bucket** `tecolote-data`; connect a custom domain such as `data.example.org` (not `r2.dev`).
2. **CORS** on the bucket, with your page's origin:
   ```json
   [{"AllowedOrigins": ["https://tecolote.example.org"], "AllowedMethods": ["GET"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 300}]
   ```
3. **API token:** R2 > Manage API tokens, *Object Read & Write*, restricted to this bucket. Put the account ID, bucket and keys in `/opt/tecolote/.env` (`R2_*`).
4. **Page:** `DATA_URL=https://data.example.org/data.json deploy/build-pages.sh`, then upload `tecolote-pages.zip` under Workers & Pages > Create > Pages > Upload assets, and add your domain. Re-upload only when the page itself changes.
5. Leave Cloudflare Web Analytics off. Cloudflare's own edge logs are outside Tecolote's control.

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
| `tecolote status` | service health: data.json age, per-source last run, events stored |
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
| `/opt/tecolote/.env` | secrets and paths (see `.env.example`) |

## Push alerts (ntfy)

Topics are per county: `<NTFY_TOPIC_PREFIX>-<fips>`, e.g. `ga-13135` for Gwinnett.

1. Use ntfy.sh, or self-host on the same VPS ([docs.ntfy.sh/install](https://docs.ntfy.sh/install/)) and add an `ntfy.` site block to your Caddy setup.
2. If self-hosting, set `auth-default-access: read-only` so anyone can subscribe but only you can publish. Create a user and token: `ntfy user add --role=admin tecolote` then `ntfy token add tecolote`.
3. Put `NTFY_BASE_URL` and `NTFY_TOKEN` in `/opt/tecolote/.env`.
4. Review drafts with `tecolote alerts` and send with `tecolote approve ID`.

## Backup and restore

Nightly `sqlite3 .backup` to `/opt/tecolote/data/backups` (14 kept). Backups are scrubbed of raw events (URLs, headlines) before they are compressed; only aggregates and alerts are kept. Set `BACKUP_TARGET` for an off-box rsync copy.

To restore on a new VPS: run the server steps, `systemctl stop tecolote`, `gunzip` the latest backup to `/opt/tecolote/data/tecolote.db` (owned by `tecolote`), then `systemctl start tecolote`.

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

## Log retention

`install.sh` installs `deploy/journald-tecolote.conf`: the systemd journal for the whole host is kept in RAM only and rotated and erased about hourly (set `TECOLOTE_KEEP_LOGS=1` to skip). Caddy access logs are already discarded. Raw events are deleted after 72 hours.

## Hardening the host

`sudo ./deploy/harden.sh` prints an audit and changes nothing. `sudo ./deploy/harden.sh apply` then sets up an input-only nftables firewall (every port listening today stays open, everything else inbound is dropped; it rolls back unless you confirm within 60 seconds), SSH key-only login (only if your sudo user has an authorized key), fail2ban for SSH, automatic security updates, kernel and core-dump settings, and optional swap-off. Other services on the host, including their forwarding and NAT rules, are not touched. It cannot add disk encryption; the audit says so if it is missing. The tecolote service also runs in a locked-down systemd sandbox; check it with `systemd-analyze security tecolote`.

## Scrubbing the server

`sudo /opt/tecolote/deploy/scrub.sh` shreds old backups, empties the SQLite WAL, rewrites the database without free pages and clears the tecolote and caddy journals. Add `--all` to also delete every stored event and alert. Deleted rows are zeroed (`secure_delete`) and the WAL is truncated after each hourly purge. It cannot reach off-box backups (`BACKUP_TARGET`), provider snapshots or SSD wear-leveling; use full-disk encryption for those.
