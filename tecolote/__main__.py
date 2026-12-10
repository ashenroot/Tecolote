"""Command line.

  tecolote run              start the scheduler (what systemd runs)
  tecolote once             run every job once, then exit
  tecolote publish          rebuild data.json now
  tecolote purge            delete expired raw events now
  tecolote check-config     load and validate config/*.yaml
  tecolote alerts           list pending alerts
  tecolote approve ID       send alert ID to its county's ntfy topic
  tecolote reject ID        discard alert ID
  tecolote status           what is running, per-source results, data.json age
  tecolote probe URL...     check candidate feeds (see tecolote/probe.py)
"""
from __future__ import annotations

import argparse
import logging
import os
import sys

from . import config as config_mod
from . import runner
from .core.store import Store
from .publish import alerts as alerts_mod
from .publish.build_json import publish
from .runner import make_uploader
from .settings import Settings


def status(cfg, store, s) -> int:
    import json
    from .core.store import parse_iso, utcnow
    now = utcnow()

    def ago(ts: str) -> str:
        m = (now - parse_iso(ts)).total_seconds() / 60
        return f"{m:.0f}m ago" if m < 120 else f"{m / 60:.1f}h ago"

    path = s.public_dir / "data.json"
    if path.exists():
        d = json.loads(path.read_text())
        levels = [c["level_n"] for c in d["counties"]]
        print(f"data.json: {ago(d['generated_at'])}, {len(d['signals'])} signals, "
              f"{sum(1 for x in levels if x > 0)} counties above Bajo  ({path})")
    else:
        print(f"data.json: MISSING at {path}")
    rows = store.recent_events(now.replace(year=now.year - 1))
    by_src: dict[str, int] = {}
    for r in rows:
        by_src[r["source"]] = by_src.get(r["source"], 0) + 1
    print(f"events stored: {len(rows)} (raw events expire after 72h)\n")
    print(f"{'source':<20} {'last run':<12} {'result':<8} {'events':>6}")
    never = 0
    for src in cfg.sources:
        if not src.enabled:
            continue
        v = store.get_meta(f"run:{src.id}")
        if not v:
            never += 1
            print(f"{src.id:<20} {'never':<12} {'-':<8} {by_src.get(src.id, 0):>6}")
            continue
        ts, state, detail = v.split("|", 2)
        res = f"+{detail} new" if state == "ok" else "ERROR"
        print(f"{src.id:<20} {ago(ts):<12} {res:<8} {by_src.get(src.id, 0):>6}" + (f"   {detail}" if state != "ok" else ""))
    if never:
        print(f"\n{never} source(s) have never run: is the service running? (systemctl status tecolote)")
    return 0


def probe_main(argv: list[str]) -> int:
    from .probe import FAIL, probe, render
    p = argparse.ArgumentParser(prog="tecolote probe", description="Check candidate RSS/Atom feeds.")
    p.add_argument("urls", nargs="*")
    p.add_argument("--configured", action="store_true", help="check every source in sources.yaml")
    p.add_argument("--georgia-only", action="store_true",
                   help="treat the feed as Georgia-only (local outlet), as in sources.yaml")
    p.add_argument("--llm", action="store_true", help="classify with the LLM (costs API calls)")
    p.add_argument("--items", action="store_true", help="list every fresh item and its outcome")
    a = p.parse_args(argv)
    s = Settings.from_env()
    cfg = config_mod.load(s.config_dir)
    targets = [(u, a.georgia_only) for u in a.urls]
    if a.configured:
        targets += [(x.url, x.georgia_only) for x in cfg.sources if x.kind == "rss"]
    if not targets:
        p.error("give one or more URLs, or --configured")
    failed = 0
    for url, ga in targets:
        rep = probe(url, cfg, s, georgia_only=ga, use_llm=a.llm, show_items=a.items)
        print(render(rep), end="\n\n")
        failed += rep.verdict == FAIL
    return 1 if failed else 0


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["probe"]:
        return probe_main(argv[1:])
    p = argparse.ArgumentParser(prog="tecolote")
    p.add_argument("command", choices=["run", "once", "publish", "purge", "check-config",
                                       "alerts", "approve", "reject", "status"])
    p.add_argument("id", nargs="?", type=int)
    p.add_argument("-v", "--verbose", action="store_true")
    a = p.parse_args(argv)

    logging.basicConfig(level=logging.DEBUG if a.verbose else logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    s = Settings.from_env()

    if a.command == "run":
        runner.run_forever(s)
        return 0
    if a.command == "once":
        runner.run_once(s)
        return 0

    cfg = config_mod.load(s.config_dir)
    if a.command == "check-config":
        print(f"ok: {len(cfg.counties)} counties, {len(cfg.places) + len(cfg.ambiguous_places)} places, "
              f"{sum(x.enabled for x in cfg.sources)} enabled sources, {len(cfg.is_287g)} 287(g) counties")
        return 0

    store = Store(s.db_path)
    if a.command == "status":
        return status(cfg, store, s)
    if a.command == "publish":
        d = publish(cfg, store, s.public_dir, uploader=make_uploader(s))
        print(f"published: metro {d['metro']['level']}, {len(d['signals'])} signals")
    elif a.command == "purge":
        print(f"purged {store.purge_expired()} rows")
    elif a.command == "alerts":
        rows = store.pending_alerts()
        for r in rows:
            print(f"{r['id']:>4}  {r['created_at']}  {r['summary']}")
        if not rows:
            print("no pending alerts")
    elif a.command in ("approve", "reject"):
        if a.id is None:
            p.error(f"{a.command} needs an alert id")
        row = next((r for r in store.pending_alerts() if r["id"] == a.id), None)
        if row is None:
            print(f"no pending alert {a.id}", file=sys.stderr)
            return 1
        if a.command == "approve":
            if not s.ntfy_base_url:
                print("NTFY_BASE_URL is not set", file=sys.stderr)
                return 1
            alerts_mod.send(s.ntfy_base_url, s.ntfy_token, os.environ.get("NTFY_TOPIC_PREFIX", "ga"),
                            row["county_fips"], cfg.county_short(row["county_fips"]), row["level"],
                            os.environ.get("TECOLOTE_PAGE_URL", "https://example.org"))
            store.decide_alert(a.id, "sent")
            print(f"sent alert {a.id}")
        else:
            store.decide_alert(a.id, "rejected")
            print(f"rejected alert {a.id}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
