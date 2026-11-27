"""Feed checker: is a candidate RSS/Atom feed worth adding to sources.yaml?

  tecolote probe URL [URL ...] [--georgia-only] [--llm] [--items]
  tecolote probe --configured            check every source in sources.yaml

Read-only: never writes to the database. Rules-only classification unless --llm.

Checks
  fetch        HTTP status, redirects, content type, size, response time
  conditional  ETag / Last-Modified present, and a repeat request returns 304
  parse        well-formed, entry count
  dates        share of items with a publish date
  freshness    age of newest item; how many fall inside the freshness window
  text         summary length (catches paywall / title-only feeds)
  pipeline     how many fresh items pass the classifier and resolve to a GA county
"""
from __future__ import annotations

import statistics
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import feedparser
import httpx

from .collectors.rss import TAG, evaluate
from .config import Config
from .core.store import utcnow
from .settings import Settings

PASS, WARN, FAIL = "PASS", "WARN", "FAIL"


@dataclass
class Report:
    url: str
    checks: list[tuple[str, str, str]] = field(default_factory=list)   # (status, name, detail)
    items: list[str] = field(default_factory=list)

    def add(self, status: str, name: str, detail: str) -> None:
        self.checks.append((status, name, detail))

    @property
    def verdict(self) -> str:
        states = {c[0] for c in self.checks}
        return FAIL if FAIL in states else WARN if WARN in states else PASS


def _age(d: timedelta) -> str:
    h = d.total_seconds() / 3600
    return f"{h * 60:.0f}m" if h < 1 else f"{h:.1f}h" if h < 48 else f"{h / 24:.1f}d"


def probe(url: str, cfg: Config, settings: Settings, georgia_only: bool = False,
          use_llm: bool = False, show_items: bool = False,
          client: httpx.Client | None = None, now: datetime | None = None) -> Report:
    now = now or utcnow()
    rep = Report(url)
    client = client or httpx.Client(timeout=20, follow_redirects=True,
                                    headers={"User-Agent": settings.user_agent})

    # fetch
    if url.startswith("file://"):
        raw, headers = Path(url[7:]).read_bytes(), {}
        rep.add(PASS, "fetch", "local file")
    else:
        t0 = time.monotonic()
        try:
            r = client.get(url)
        except httpx.HTTPError as e:
            rep.add(FAIL, "fetch", f"{type(e).__name__}: {e}")
            return rep
        dt = time.monotonic() - t0
        if r.status_code != 200:
            rep.add(FAIL, "fetch", f"HTTP {r.status_code}")
            return rep
        raw, headers = r.content, r.headers
        redirect = f", redirected to {r.url}" if str(r.url) != url else ""
        ctype = headers.get("content-type", "?").split(";")[0]
        ok = any(k in ctype for k in ("xml", "rss", "atom"))
        rep.add(PASS if ok and dt < 10 else WARN, "fetch",
                f"200 in {dt:.1f}s, {len(raw) / 1024:.0f} KB, {ctype}{redirect}")

        # conditional GET
        cond = {}
        if etag := headers.get("etag"):
            cond["If-None-Match"] = etag
        if lm := headers.get("last-modified"):
            cond["If-Modified-Since"] = lm
        if not cond:
            rep.add(WARN, "conditional", "no ETag or Last-Modified; every poll downloads the full feed")
        else:
            try:
                r2 = client.get(url, headers=cond)
                rep.add(PASS if r2.status_code == 304 else WARN, "conditional",
                        f"{'/'.join(k[3:] for k in cond)} sent, repeat request returned {r2.status_code}")
            except httpx.HTTPError as e:
                rep.add(WARN, "conditional", f"repeat request failed: {e}")

    # parse
    feed = feedparser.parse(raw)
    n = len(feed.entries)
    if n == 0:
        rep.add(FAIL, "parse", f"no entries{' (malformed: ' + str(feed.bozo_exception) + ')' if feed.bozo else ''}")
        return rep
    title = feed.feed.get("title", "?")
    rep.add(WARN if feed.bozo else PASS, "parse",
            f"'{title}', {n} entries{' (parsed with errors)' if feed.bozo else ''}")

    # dates
    evals = [evaluate(e, cfg, georgia_only,
                      settings.anthropic_api_key if use_llm else None, settings.llm_model)
             for e in feed.entries]
    dated = [e.published for e in evals if e.published]
    share = len(dated) / n
    rep.add(PASS if share == 1 else WARN if share >= 0.8 else FAIL, "dates",
            f"{len(dated)}/{n} items dated" + ("" if share == 1 else "; undated items are treated as 'now'"))

    # freshness
    window = timedelta(hours=cfg.scoring["freshness_hours"])
    fresh = [e for e in evals if e.published and timedelta(hours=-1) <= now - e.published <= window]
    if dated:
        newest = now - max(dated)
        gaps = sorted(dated, reverse=True)
        gap = statistics.median((a - b).total_seconds() for a, b in zip(gaps, gaps[1:])) if len(gaps) > 1 else 0
        status = PASS if newest < timedelta(hours=24) else WARN if newest < window else FAIL
        rep.add(status, "freshness",
                f"newest {_age(newest)} old, median gap {_age(timedelta(seconds=gap))}, "
                f"{len(fresh)} within {cfg.scoring['freshness_hours']}h window")

    # text
    lens = [len(TAG.sub(" ", e.get("summary", "")).split()) for e in feed.entries]
    med = statistics.median(lens)
    empty = sum(1 for x in lens if x < 5)
    rep.add(PASS if med >= 20 else WARN, "text",
            f"median summary {med:.0f} words, {empty} near-empty"
            + ("; classifier sees little beyond titles" if med < 20 else ""))

    # pipeline
    relevant = [e for e in fresh if e.relevant]
    placed = [e for e in relevant if e.counties]
    rep.add(PASS, "pipeline",
            f"{len(fresh)} fresh -> {len(relevant)} relevant -> {len(placed)} placed in a GA county"
            + (" (LLM)" if use_llm and settings.anthropic_api_key else " (rules only)"))

    if show_items:
        for e in sorted(fresh, key=lambda x: x.published, reverse=True):
            mark = ("+" if e.counties else "?") if e.relevant else "-"
            where = ",".join(cfg.county_short(f) for f in e.counties[:3]) if e.counties else ""
            kind = f"{e.event_type} {e.confidence:.2f}" if e.relevant else ""
            rep.items.append(f"  {mark} {_age(now - e.published):>6}  {kind:<16} {where:<20} {e.title[:90]}")
    return rep


def render(rep: Report) -> str:
    lines = [f"{rep.verdict}  {rep.url}"]
    lines += [f"  {s:<4}  {name:<11} {detail}" for s, name, detail in rep.checks]
    if rep.items:
        lines.append("  items (+ placed, ? relevant but no county, - rejected):")
        lines += rep.items
    return "\n".join(lines)
