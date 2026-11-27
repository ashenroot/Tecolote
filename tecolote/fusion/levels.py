"""County levels from recent events.

Per county:
1. Each event's strength = class weight * confidence * exp(-age / tau).
2. Per class, keep the strongest event; repeated items from one class count once.
3. A class "signals" when its strength >= min_signal. Starters and corroborators
   count toward the level, but corroborators only when a starter signals.
   Amplifiers never count as a class; they only raise confidence.
4. Level by rule:
     0 Bajo      no signals
     1 Moderado  one class
     2 Elevado   two independent classes
     3 Alto      three or more, or "official" plus one other
5. Confidence = noisy-OR over signalling classes, plus a capped amplifier boost.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from ..config import Config
from ..core.store import Store, parse_iso, utcnow

LEVELS = ["bajo", "moderado", "elevado", "alto"]


@dataclass
class CountyState:
    fips: str
    level: int = 0
    confidence: float = 0.0
    classes: list[str] = field(default_factory=list)
    n_events: int = 0


def score(cfg: Config, store: Store, now: datetime | None = None) -> dict[str, CountyState]:
    now = now or utcnow()
    sc = cfg.scoring
    rows = store.recent_events(now - timedelta(hours=sc["window_hours"]))

    best: dict[str, dict[str, float]] = {}      # fips -> class -> strength
    counts: dict[str, int] = {}
    for r in rows:
        rule = cfg.classes.get(r["source_class"])
        if rule is None:
            continue
        age_h = max(0.0, (now - parse_iso(r["observed_at"])).total_seconds() / 3600)
        strength = rule.weight * r["confidence"] * math.exp(-age_h / rule.tau_hours)
        per = best.setdefault(r["county_fips"], {})
        per[r["source_class"]] = max(per.get(r["source_class"], 0.0), strength)
        counts[r["county_fips"]] = counts.get(r["county_fips"], 0) + 1

    out: dict[str, CountyState] = {}
    for fips, per in best.items():
        role = lambda c: cfg.classes[c].role
        signalling = {c: s for c, s in per.items() if s >= sc["min_signal"]}
        starters = [c for c in signalling if role(c) == "starter"]
        counted = starters + ([c for c in signalling if role(c) == "corroborator"] if starters else [])

        n = len(counted)
        if n == 0:
            level = 0
        elif n >= 3 or ("official" in counted and n >= 2):
            level = 3
        else:
            level = n  # 1 -> moderado, 2 -> elevado

        conf = 1 - math.prod(1 - signalling[c] for c in counted) if counted else 0.0
        amps = [s for c, s in per.items() if role(c) == "amplifier"]
        if counted and amps:
            conf = min(1.0, conf + sc["amplifier_boost"] * min(1.0, max(amps)))

        out[fips] = CountyState(fips, level, round(conf, 3), sorted(counted), counts[fips])
    return out
