from tecolote.core.geo import resolve


def fips(cfg, name):
    return next(k for k, v in cfg.counties.items() if v == f"{name} County")


def r(cfg, text, **kw):
    return resolve(text, cfg.counties, cfg.places, cfg.ambiguous_places, **kw)


def test_county_needs_qualifier(cfg):
    assert r(cfg, "Protest at city hall in Atlanta") == [fips(cfg, "Fulton")]
    assert fips(cfg, "Hall") in r(cfg, "Agents seen in Hall County, Georgia")


def test_spanish_county(cfg):
    assert r(cfg, "Redada en el condado de Gwinnett, Georgia") == [fips(cfg, "Gwinnett")]


def test_out_of_state_county_rejected(cfg):
    assert r(cfg, "ICE raid in Fulton County, Pennsylvania") == []


def test_georgia_only_source_trusts_county(cfg):
    assert r(cfg, "Checkpoint reported in Coweta County", georgia_only=True) == [fips(cfg, "Coweta")]


def test_shared_place_needs_cue(cfg):
    assert r(cfg, "Raid in Columbus, Ohio") == []
    assert r(cfg, "Raid in Columbus, Georgia") == [fips(cfg, "Muscogee")]


def test_distinct_place_and_accents(cfg):
    assert r(cfg, "Operativo cerca de Doraville") == [fips(cfg, "DeKalb")]


def test_order_and_dedupe(cfg):
    out = r(cfg, "Arrests in Norcross and Lilburn, then Newnan")
    assert out == [fips(cfg, "Gwinnett"), fips(cfg, "Coweta")]


def test_gnews_source_builds_url():
    from tecolote.config import Source
    s = Source(id="x", kind="gnews", source_class="news", query="site:example.com ICE when:3d", lang="es")
    assert s.kind == "rss" and "site%3Aexample.com" in s.url and "ceid=US:es-419" in s.url


def test_web_counties_json_matches_config(cfg):
    """web/counties.json feeds the alert checkboxes; regenerate it if config changes."""
    import json
    from pathlib import Path
    rows = json.loads((Path(__file__).parent.parent / "web" / "counties.json").read_text())
    expected = [{"fips": f, "name": n, "metro": f in cfg.metro}
                for f, n in sorted(cfg.counties.items(), key=lambda kv: kv[1])]
    assert rows == expected and len(rows) == 159
