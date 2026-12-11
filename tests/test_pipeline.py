import json
from datetime import timedelta
from pathlib import Path

from tecolote.collectors import rss
from tecolote.config import Source
from tecolote.publish.build_json import publish
from tecolote.settings import Settings

from .conftest import NOW

FIXTURE = Path(__file__).parent / "fixtures" / "news.xml"


def settings(tmp_path):
    return Settings(db_path=tmp_path / "db", public_dir=tmp_path / "web", config_dir=tmp_path,
                    user_agent="test", anthropic_api_key=None, llm_model="",
                    ntfy_base_url=None, ntfy_token=None)


def test_rss_to_data_json(cfg, store, tmp_path):
    src = Source(id="fixture", kind="rss", url=f"file://{FIXTURE}", source_class="news", link=True)
    cfg.sources.append(src)
    added = rss.collect(src, cfg, store, settings(tmp_path), now=NOW)
    assert added == 2        # Norcross raid (syndicated copy collapsed) + Coweta checkpoint

    data = publish(cfg, store, tmp_path / "web", now=NOW)
    by_name = {c["name"]: c for c in data["counties"]}
    assert by_name["Gwinnett"]["level"] == "moderado"
    assert by_name["Coweta"]["level"] == "moderado" and by_name["Coweta"]["is_287g"]
    assert data["metro"]["level"] == "moderado"

    text = (tmp_path / "web" / "data.json").read_text()
    assert "Norcross" not in text                                 # no headline snippets leak
    sigs = json.loads(text)["signals"]
    assert sigs and all(g["url"].startswith("http") and g["source"] == "fixture" for g in sigs)
    assert json.loads(text)["generated_at"] == "2026-11-27T18:00:00Z"


def test_retention_purges(cfg, store, tmp_path):
    src = Source(id="fixture", kind="rss", url=f"file://{FIXTURE}", source_class="news")
    rss.collect(src, cfg, store, settings(tmp_path), now=NOW)
    assert store.purge_expired(NOW + timedelta(hours=71)) == 0
    assert store.purge_expired(NOW + timedelta(hours=73)) == 2


def test_alert_drafted_on_rise(cfg, store, tmp_path):
    from tecolote.core.store import Event
    for cls in ("news", "social"):
        store.add_event(Event(cls, cls, "raid", "13135", NOW - timedelta(hours=1), 0.9,
                              f"o-{cls}", f"o-{cls}:13135"), 72, now=NOW)
    publish(cfg, store, tmp_path / "web", now=NOW)
    pending = store.pending_alerts()
    assert len(pending) == 1 and pending[0]["level"] == 2
    publish(cfg, store, tmp_path / "web", now=NOW)        # no repeat at same level
    assert len(store.pending_alerts()) == 1


def test_status_reports_runs(cfg, store, tmp_path, capsys, monkeypatch):
    from tecolote.__main__ import status
    from tecolote.publish.build_json import publish
    from tecolote.runner import _tracked
    from tecolote.settings import Settings
    s = Settings.from_env()
    s = Settings(**{**s.__dict__, "public_dir": tmp_path})
    publish(cfg, store, tmp_path, NOW)
    first = cfg.sources[0].id
    _tracked(store, first, lambda: 3)
    status(cfg, store, s)
    out = capsys.readouterr().out
    assert "data.json:" in out and first in out and "+3 new" in out and "never run" in out


def test_google_news_requests_are_spaced(monkeypatch):
    from tecolote.collectors import rss as rss_mod
    sleeps = []
    clock = [1000.0]
    monkeypatch.setattr(rss_mod.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(rss_mod.time, "sleep", lambda s: (sleeps.append(s), clock.__setitem__(0, clock[0] + s)))
    rss_mod._last_request.clear()
    rss_mod._throttle("https://news.google.com/rss/search?q=a")
    rss_mod._throttle("https://news.google.com/rss/search?q=b")
    rss_mod._throttle("https://www.wsbtv.com/feed")
    assert len(sleeps) == 1 and 4.9 < sleeps[0] <= 5.0


def test_429_retries_once(monkeypatch):
    import httpx
    from tecolote.collectors import rss as rss_mod
    calls = []

    def fake_get(url, **kw):
        calls.append(url)
        return httpx.Response(429 if len(calls) == 1 else 200, headers={"retry-after": "2"}, content=b"<rss/>")
    monkeypatch.setattr(rss_mod.httpx, "get", fake_get)
    monkeypatch.setattr(rss_mod.time, "sleep", lambda s: None)
    r = rss_mod._get("https://example.com/feed", {})
    assert r.status_code == 200 and len(calls) == 2


def test_social_signals_carry_no_link(cfg, store, tmp_path):
    from tecolote.core.store import Event
    ev = Event(source="x", source_class="social", event_type="sighting", county_fips="13135",
               observed_at=NOW, confidence=0.9, origin_id="o", dedupe_key="o:13135",
               url="https://example.com/@someone/123", snippet="s")
    store.add_event(ev, 72, NOW)
    data = publish(cfg, store, tmp_path / "web", now=NOW)
    assert "url" not in data["signals"][0] and "source" not in data["signals"][0]
    assert "example.com" not in (tmp_path / "web" / "data.json").read_text()


def test_unlinked_source_carries_no_link(cfg, store, tmp_path):
    src = Source(id="feed", kind="rss", url=f"file://{FIXTURE}", source_class="news")   # link defaults to False
    cfg.sources.append(src)
    rss.collect(src, cfg, store, settings(tmp_path), now=NOW)
    data = publish(cfg, store, tmp_path / "web", now=NOW)
    assert data["signals"] and all("url" not in g for g in data["signals"])


def test_purge_leaves_no_deleted_text_on_disk(tmp_path):
    from datetime import timedelta
    from tecolote.core.store import Store, Event, utcnow
    st = Store(tmp_path / "t.db")
    marker = "ZZQUXMARKERHEADLINE"
    old = utcnow() - timedelta(hours=100)
    ev = Event("s", "news", "checkpoint", "13135", old, 0.5, "o1", "k1",
               url="https://example.com/" + marker, snippet=marker)
    assert st.add_event(ev, retention_hours=72, now=old)
    assert st.purge_expired() == 1
    blob = b"".join(p.read_bytes() for p in tmp_path.glob("t.db*"))
    assert marker.encode() not in blob
