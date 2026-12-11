"""Write the public data.json and record daily aggregates and alert drafts.

data.json carries no snippets, handles or addresses: counties, levels, event types,
source classes and times. A signal also carries a link to the published article or
statement it came from, but only for sources marked `link: true` (public articles and statements) whose class
publishes openly (LINKABLE). Data feeds are never linked.
Social, call and traffic signals never carry a link.
"""
from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

from ..config import Config
from ..core.store import Store, iso, utcnow
from ..fusion.levels import LEVELS, CountyState, score


def tier(conf: float) -> str:
    return "alta" if conf >= 0.7 else "media" if conf >= 0.4 else "baja"


LINKABLE = {"news", "official", "civic", "consulate"}


def build(cfg: Config, store: Store, now: datetime | None = None) -> tuple[dict, dict[str, CountyState]]:
    now = now or utcnow()
    states = score(cfg, store, now)

    counties = []
    for fips in sorted(set(cfg.metro) | set(states)):
        st = states.get(fips, CountyState(fips))
        counties.append({
            "fips": fips,
            "name": cfg.county_short(fips),
            "level": LEVELS[st.level],
            "level_n": st.level,
            "confidence": st.confidence,
            "classes": st.classes,
            "is_287g": fips in cfg.is_287g,
            "metro": fips in cfg.metro,
        })

    metro_level = max((states[f].level for f in cfg.metro if f in states), default=0)
    hot = [c["name"] for c in counties if c["metro"] and c["level_n"] == metro_level and metro_level > 0]

    names = {src.id: (src.name or src.id) for src in cfg.sources}
    linked = {src.id for src in cfg.sources if src.link}
    seen, signals = set(), []
    for r in store.recent_events(now - timedelta(hours=cfg.scoring["window_hours"])):
        key = (r["origin_id"], r["county_fips"])
        if key in seen:
            continue
        seen.add(key)
        sig = {
            "county": cfg.county_short(r["county_fips"]),
            "type": r["event_type"],
            "class": r["source_class"],
            "observed_at": r["observed_at"],
            "tier": tier(r["confidence"] * cfg.classes[r["source_class"]].weight),
        }
        if r["source"] in linked and r["source_class"] in LINKABLE and (r["url"] or "").startswith(("http://", "https://")):
            sig["url"] = r["url"]
            sig["source"] = names.get(r["source"], r["source"])
        signals.append(sig)
        if len(signals) >= cfg.scoring["publish_signals"]:
            break

    return {
        "generated_at": iso(now),
        "metro": {"level": LEVELS[metro_level], "level_n": metro_level, "counties": hot},
        "counties": counties,
        "signals": signals,
    }, states


def write_atomic(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".data-", suffix=".json")
    with os.fdopen(fd, "w") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.chmod(tmp, 0o644)
    os.replace(tmp, path)


def record(cfg: Config, store: Store, data: dict, states: dict[str, CountyState]) -> list[int]:
    """Daily aggregates + draft alerts when a county rises to elevado or higher."""
    day = data["generated_at"][:10]
    drafted = []
    for c in data["counties"]:
        if c["level_n"] > 0:
            store.upsert_daily(c["fips"], day, c["level_n"], c["confidence"],
                               states[c["fips"]].n_events, ",".join(c["classes"]))
        prev = int(store.get_meta(f"level:{c['fips']}", "0"))
        if c["level_n"] >= 2 and c["level_n"] > prev:
            summary = f"{c['name']}: {c['level']} ({', '.join(c['classes'])})"
            drafted.append(store.draft_alert(c["fips"], c["level_n"], summary))
        store.set_meta(f"level:{c['fips']}", str(c["level_n"]))
    return drafted


def publish(cfg: Config, store: Store, public_dir: Path, now: datetime | None = None,
            uploader=None) -> dict:
    """Write data.json locally, then hand it to `uploader` (e.g. R2) if given.

    Alert drafting runs even if the upload fails, so a Cloudflare outage cannot
    cause a missed alert; the error is re-raised afterwards so the runner logs it.
    """
    data, states = build(cfg, store, now)
    write_atomic(public_dir / "data.json", data)
    err = None
    if uploader:
        try:
            uploader(public_dir / "data.json")
        except Exception as e:      # noqa: BLE001
            err = e
    record(cfg, store, data, states)
    if err:
        raise err
    return data
