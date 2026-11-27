from datetime import timedelta

from tecolote.core.store import Event
from tecolote.fusion.levels import score

from .conftest import NOW

GW = "13135"  # Gwinnett


def ev(cls, hours_ago=1, conf=0.8, origin=None, fips=GW):
    origin = origin or f"{cls}-{hours_ago}-{conf}"
    return Event(source=cls, source_class=cls, event_type="raid", county_fips=fips,
                 observed_at=NOW - timedelta(hours=hours_ago), confidence=conf,
                 origin_id=origin, dedupe_key=f"{origin}:{fips}")


def add(store, *events):
    for e in events:
        store.add_event(e, 72, now=NOW)


def test_one_class_is_moderado(cfg, store):
    add(store, ev("news"), ev("news", 2))          # same class twice counts once
    s = score(cfg, store, NOW)[GW]
    assert s.level == 1 and s.classes == ["news"]


def test_two_classes_elevado_official_alto(cfg, store):
    add(store, ev("news"), ev("social", conf=0.9))
    assert score(cfg, store, NOW)[GW].level == 2
    add(store, ev("official"))
    assert score(cfg, store, NOW)[GW].level == 3


def test_corroborator_alone_counts_for_nothing(cfg, store):
    add(store, ev("calls", conf=1.0))
    assert score(cfg, store, NOW)[GW].level == 0


def test_decay_drops_old_signal(cfg, store):
    add(store, ev("social", hours_ago=48, conf=0.9))   # 0.45*0.9*e^-4 is tiny
    assert score(cfg, store, NOW)[GW].level == 0


def test_amplifier_raises_confidence_not_level(cfg, store):
    add(store, ev("news"))
    base = score(cfg, store, NOW)[GW]
    add(store, ev("volume", conf=1.0))
    boosted = score(cfg, store, NOW)[GW]
    assert boosted.level == base.level == 1 and boosted.confidence > base.confidence
