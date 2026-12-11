"""SQLite store.

Tables
- events:        normalized items, deleted at expires_at (72 h by default).
                 Holds a URL and a short snippet only so an operator can check
                 a signal; both go when the row goes.
- county_daily:  long-term aggregates (one row per county per day). The only
                 data kept past retention, and what backtesting uses.
- alerts:        drafted alerts awaiting operator approval.
- meta:          small key/value state (HTTP ETags, last level per county).
"""
from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
    id            INTEGER PRIMARY KEY,
    source        TEXT NOT NULL,
    source_class  TEXT NOT NULL,
    event_type    TEXT NOT NULL,
    county_fips   TEXT NOT NULL,
    observed_at   TEXT NOT NULL,
    ingested_at   TEXT NOT NULL,
    confidence    REAL NOT NULL,
    origin_id     TEXT NOT NULL,
    dedupe_key    TEXT NOT NULL UNIQUE,
    url           TEXT,
    snippet       TEXT,
    expires_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_county_time ON events (county_fips, observed_at);
CREATE INDEX IF NOT EXISTS events_expires ON events (expires_at);

CREATE TABLE IF NOT EXISTS county_daily (
    county_fips TEXT NOT NULL,
    day         TEXT NOT NULL,
    max_level   INTEGER NOT NULL,
    max_conf    REAL NOT NULL,
    n_events    INTEGER NOT NULL,
    classes     TEXT NOT NULL,
    PRIMARY KEY (county_fips, day)
);

CREATE TABLE IF NOT EXISTS alerts (
    id          INTEGER PRIMARY KEY,
    county_fips TEXT NOT NULL,
    level       INTEGER NOT NULL,
    summary     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'pending',   -- pending | sent | rejected
    decided_at  TEXT
);

CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_iso(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


@dataclass
class Event:
    source: str
    source_class: str
    event_type: str
    county_fips: str
    observed_at: datetime
    confidence: float
    origin_id: str
    dedupe_key: str
    url: str | None = None
    snippet: str | None = None


class Store:
    def __init__(self, path: Path | str):
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(path))
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA secure_delete=ON")   # zero deleted rows instead of leaving them in free pages
        self.db.executescript(SCHEMA)

    # --- events ---------------------------------------------------------
    def add_event(self, ev: Event, retention_hours: float, now: datetime | None = None) -> bool:
        """Insert; returns False if the dedupe_key was already seen."""
        now = now or utcnow()
        expires = now.timestamp() + retention_hours * 3600
        cur = self.db.execute(
            """INSERT OR IGNORE INTO events
               (source, source_class, event_type, county_fips, observed_at, ingested_at,
                confidence, origin_id, dedupe_key, url, snippet, expires_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
            (ev.source, ev.source_class, ev.event_type, ev.county_fips, iso(ev.observed_at),
             iso(now), ev.confidence, ev.origin_id, ev.dedupe_key, ev.url,
             (ev.snippet or "")[:280] or None,
             iso(datetime.fromtimestamp(expires, timezone.utc))),
        )
        self.db.commit()
        return cur.rowcount == 1

    def recent_events(self, since: datetime) -> list[sqlite3.Row]:
        return self.db.execute(
            "SELECT * FROM events WHERE observed_at >= ? ORDER BY observed_at DESC",
            (iso(since),),
        ).fetchall()

    def purge_expired(self, now: datetime | None = None) -> int:
        cur = self.db.execute("DELETE FROM events WHERE expires_at < ?", (iso(now or utcnow()),))
        self.db.commit()
        # Fold the WAL into the main file and truncate it so old row versions do not linger there.
        self.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        return cur.rowcount

    # --- aggregates -----------------------------------------------------
    def upsert_daily(self, fips: str, day: str, level: int, conf: float, n: int, classes: str) -> None:
        self.db.execute(
            """INSERT INTO county_daily VALUES (?,?,?,?,?,?)
               ON CONFLICT(county_fips, day) DO UPDATE SET
                 max_level = MAX(max_level, excluded.max_level),
                 max_conf  = MAX(max_conf, excluded.max_conf),
                 n_events  = MAX(n_events, excluded.n_events),
                 classes   = CASE WHEN excluded.max_level >= max_level
                                  THEN excluded.classes ELSE classes END""",
            (fips, day, level, conf, n, classes),
        )
        self.db.commit()

    # --- alerts ---------------------------------------------------------
    def draft_alert(self, fips: str, level: int, summary: str) -> int:
        cur = self.db.execute(
            "INSERT INTO alerts (county_fips, level, summary, created_at) VALUES (?,?,?,?)",
            (fips, level, summary, iso(utcnow())),
        )
        self.db.commit()
        return cur.lastrowid

    def pending_alerts(self) -> list[sqlite3.Row]:
        return self.db.execute("SELECT * FROM alerts WHERE status='pending' ORDER BY id").fetchall()

    def decide_alert(self, alert_id: int, status: str) -> None:
        self.db.execute("UPDATE alerts SET status=?, decided_at=? WHERE id=?",
                        (status, iso(utcnow()), alert_id))
        self.db.commit()

    # --- meta -----------------------------------------------------------
    def get_meta(self, key: str, default: str | None = None) -> str | None:
        row = self.db.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
        return row["value"] if row else default

    def set_meta(self, key: str, value: str) -> None:
        self.db.execute("INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                        (key, value))
        self.db.commit()
