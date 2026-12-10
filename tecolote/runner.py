"""One process, one loop. Each job runs on its own interval; a failing job is
logged and retried next interval, never kills the loop."""
from __future__ import annotations

import logging
import signal
import time
from dataclasses import dataclass
from typing import Callable

from . import config as config_mod
from .collectors import rss
from .core.store import Store, iso, utcnow
from .publish.build_json import publish
from .publish import r2


def make_uploader(settings):
    if not settings.r2_enabled:
        return None
    client = r2.make_client(settings)
    return lambda path: r2.upload(settings, path, client=client)
from .settings import Settings

log = logging.getLogger("tecolote")


@dataclass
class Job:
    name: str
    every_s: int
    fn: Callable[[], object]
    next_at: float = 0.0


def _tracked(store: Store, source_id: str, fn: Callable[[], int]) -> None:
    """Record the outcome of each collector run so `tecolote status` can show it."""
    try:
        added = fn()
    except Exception as e:  # noqa: BLE001
        store.set_meta(f"run:{source_id}", f"{iso(utcnow())}|error|{type(e).__name__}: {e}"[:300])
        raise
    store.set_meta(f"run:{source_id}", f"{iso(utcnow())}|ok|{added}")


def build_jobs(settings: Settings) -> tuple[list[Job], Store]:
    cfg = config_mod.load(settings.config_dir)
    store = Store(settings.db_path)
    jobs: list[Job] = []
    for src in cfg.sources:
        if not src.enabled:
            continue
        if src.kind == "rss":
            jobs.append(Job(f"rss:{src.id}", src.every_minutes * 60,
                            lambda s=src: _tracked(store, s.id, lambda: rss.collect(s, cfg, store, settings))))
    jobs.append(Job("publish", 300, lambda: publish(cfg, store, settings.public_dir, uploader=make_uploader(settings))))
    jobs.append(Job("retention", 3600, lambda: log.info("purged %d rows", store.purge_expired())))
    return jobs, store


def run_once(settings: Settings) -> None:
    jobs, _ = build_jobs(settings)
    for job in jobs:
        _run(job)


def run_forever(settings: Settings) -> None:
    jobs, _ = build_jobs(settings)
    stop = False

    def _stop(*_):
        nonlocal stop
        stop = True
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)

    log.info("started with %d jobs", len(jobs))
    while not stop:
        now = time.monotonic()
        for job in jobs:
            if now >= job.next_at:
                _run(job)
                job.next_at = time.monotonic() + job.every_s
        time.sleep(5)
    log.info("stopped")


def _run(job: Job) -> None:
    try:
        job.fn()
    except Exception:  # noqa: BLE001  keep the loop alive
        log.exception("job %s failed", job.name)
