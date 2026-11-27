from pathlib import Path

import httpx

from tecolote.probe import FAIL, PASS, WARN, probe, render
from tecolote.settings import Settings

from .conftest import NOW

FIXTURE = Path(__file__).parent / "fixtures" / "news.xml"


def _settings(tmp_path):
    return Settings.from_env()   # probe never opens the database


def _client(etag=True, status=200):
    body = FIXTURE.read_bytes()

    def handler(req: httpx.Request) -> httpx.Response:
        if etag and req.headers.get("if-none-match") == '"v1"':
            return httpx.Response(304)
        h = {"content-type": "application/rss+xml"}
        if etag:
            h["etag"] = '"v1"'
        return httpx.Response(status, content=body if status == 200 else b"", headers=h)

    return httpx.Client(transport=httpx.MockTransport(handler))


def checks(rep):
    return {name: status for status, name, _ in rep.checks}


def test_probe_counts_pipeline_outcomes(cfg, tmp_path):
    rep = probe("https://feed.test/rss", cfg, _settings(tmp_path), client=_client(),
                now=NOW, show_items=True)
    c = checks(rep)
    assert c["fetch"] == PASS and c["conditional"] == PASS and c["dates"] == PASS
    pipeline = next(d for _, n, d in rep.checks if n == "pipeline")
    assert "6 fresh -> 4 relevant -> 3 placed" in pipeline
    assert any("Coweta" in line for line in rep.items)
    assert "items" in render(rep)


def test_probe_warns_without_conditional_get(cfg, tmp_path):
    rep = probe("https://feed.test/rss", cfg, _settings(tmp_path), client=_client(etag=False), now=NOW)
    assert checks(rep)["conditional"] == WARN


def test_probe_fails_on_http_error(cfg, tmp_path):
    rep = probe("https://feed.test/rss", cfg, _settings(tmp_path), client=_client(status=404), now=NOW)
    assert rep.verdict == FAIL
