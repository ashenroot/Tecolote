"""RSS/Atom collector for news outlets and official statements.

Conditional GET (ETag / Last-Modified) keeps polling polite. Only items
published within the freshness window are considered.
"""
from __future__ import annotations

import calendar
import hashlib
import logging
import re
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

import feedparser
import httpx
from urllib.parse import urlparse

from ..config import Config, Source
from ..core import geo
from ..core.classify import classify
from ..core.store import Event, Store, utcnow
from ..settings import Settings

log = logging.getLogger(__name__)
TAG = re.compile(r"<[^>]+>")


# Minimum seconds between requests to one host. Google News serves many of our sources
# and answers 429 when they arrive together (all collectors run at startup).
HOST_SPACING = {"news.google.com": 5.0}
_last_request: dict[str, float] = {}


def _throttle(url: str) -> None:
    host = urlparse(url).netloc
    gap = HOST_SPACING.get(host, 0)
    if gap:
        wait = _last_request.get(host, 0) + gap - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_request[host] = time.monotonic()


def _get(url: str, headers: dict) -> httpx.Response:
    _throttle(url)
    r = httpx.get(url, headers=headers, timeout=20, follow_redirects=True)
    if r.status_code == 429:           # one polite retry, then let the next scheduled run try
        try:
            delay = min(float(r.headers.get("retry-after", 30)), 60)
        except ValueError:
            delay = 30
        log.warning("429 from %s; retrying in %.0fs", urlparse(url).netloc, delay)
        time.sleep(delay)
        _throttle(url)
        r = httpx.get(url, headers=headers, timeout=20, follow_redirects=True)
    return r


def fetch(source: Source, store: Store, settings: Settings) -> bytes | None:
    if source.url.startswith("file://"):          # tests and local fixtures
        return Path(source.url[7:]).read_bytes()
    headers = {"User-Agent": settings.user_agent}
    if etag := store.get_meta(f"etag:{source.id}"):
        headers["If-None-Match"] = etag
    if lm := store.get_meta(f"lastmod:{source.id}"):
        headers["If-Modified-Since"] = lm
    r = _get(source.url, headers)
    if r.status_code == 304:
        return None
    r.raise_for_status()
    if "etag" in r.headers:
        store.set_meta(f"etag:{source.id}", r.headers["etag"])
    if "last-modified" in r.headers:
        store.set_meta(f"lastmod:{source.id}", r.headers["last-modified"])
    return r.content


def _published(entry) -> datetime | None:
    t = entry.get("published_parsed") or entry.get("updated_parsed")
    return datetime.fromtimestamp(calendar.timegm(t), timezone.utc) if t else None


def strip_outlet(title: str, outlet: str = "") -> str:
    """Remove a trailing " - Outlet Name" that aggregators append to titles."""
    if outlet and title.endswith(outlet):
        return re.sub(r"\s*[-|–—]\s*$", "", title[: -len(outlet)]).strip()
    return re.sub(r"\s+[-|–—]\s+[^-|–—]+$", "", title).strip()


def origin_key(title: str) -> str:
    """Same story syndicated across outlets collapses to one origin."""
    norm = re.sub(r"\s+[-|–—]\s+[^-|–—]+$", "", geo.normalize(title))  # drop " - Outlet Name"
    norm = re.sub(r"[^a-z0-9 ]", "", norm).strip()
    return hashlib.sha1(norm.encode()).hexdigest()[:16]


@dataclass
class Evaluated:
    title: str
    published: datetime | None
    relevant: bool
    event_type: str | None
    confidence: float
    counties: list[str]


def evaluate(entry, cfg: Config, georgia_only: bool, api_key: str | None = None,
             model: str = "") -> Evaluated:
    """Classify and geo-resolve one feed entry. Shared by the collector and the probe."""
    title = TAG.sub(" ", entry.get("title", ""))
    body = TAG.sub(" ", entry.get("summary", ""))
    # Outlet names ("Telemundo Atlanta") must not place a story in Georgia.
    outlet = (entry.get("source") or {}).get("title", "")
    title = strip_outlet(title, outlet)
    if outlet:
        body = body.replace(outlet, " ")
    c = classify(title, body, cfg.keywords, api_key, model)
    counties: list[str] = []
    if c.relevant:
        counties = geo.resolve(f"{title} {body} {c.places_text}", cfg.counties, cfg.places,
                               cfg.ambiguous_places, georgia_only=georgia_only)
    return Evaluated(title, _published(entry), c.relevant, c.event_type, c.confidence, counties)


def collect(source: Source, cfg: Config, store: Store, settings: Settings,
            now: datetime | None = None) -> int:
    now = now or utcnow()
    raw = fetch(source, store, settings)
    if raw is None:
        return 0
    feed = feedparser.parse(raw)
    rule = cfg.classes[source.source_class]
    max_age = timedelta(hours=cfg.scoring["freshness_hours"])
    added = 0
    for entry in feed.entries:
        published = _published(entry) or now
        if now - published > max_age or published - now > timedelta(hours=1):
            continue
        e = evaluate(entry, cfg, source.georgia_only, settings.anthropic_api_key, settings.llm_model)
        if not e.relevant:
            continue
        origin = origin_key(e.title)
        for fips in e.counties[:3]:
            ev = Event(
                source=source.id, source_class=source.source_class, event_type=e.event_type,
                county_fips=fips, observed_at=published, confidence=e.confidence,
                origin_id=origin, dedupe_key=f"{origin}:{fips}",
                url=entry.get("link"), snippet=e.title,
            )
            if store.add_event(ev, rule.retention_hours, now):
                added += 1
    log.info("%s: %d new events", source.id, added)
    return added
