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
    src = Source(id="fixture", kind="rss", url=f"file://{FIXTURE}", source_class="news")
    added = rss.collect(src, cfg, store, settings(tmp_path), now=NOW)
    assert added == 2        # Norcross raid (syndicated copy collapsed) + Coweta checkpoint

    data = publish(cfg, store, tmp_path / "web", now=NOW)
    by_name = {c["name"]: c for c in data["counties"]}
    assert by_name["Gwinnett"]["level"] == "moderado"
    assert by_name["Coweta"]["level"] == "moderado" and by_name["Coweta"]["is_287g"]
    assert data["metro"]["level"] == "moderado"

    text = (tmp_path / "web" / "data.json").read_text()
    assert "example.com" not in text and "Norcross" not in text   # no URLs or snippets leak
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
