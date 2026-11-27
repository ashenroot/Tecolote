"""Resolve free text to Georgia county FIPS codes. County level only, never addresses.

Rules
- Counties match only with a qualifier ("Hall County", "condado de Hall"),
  because bare names collide with ordinary words ("city hall", "fayette street").
- Places (cities/towns) come from config/places.yaml.
- County names exist in other states (Fulton County, PA), so a county-only match
  needs a Georgia cue unless the source is Georgia-only.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

GA_CUE = re.compile(r"\b(georgia|ga\.|, ga\b|atlanta|metro atlanta)\b", re.I)


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", text.lower()).strip()


@lru_cache(maxsize=4)
def _county_patterns(items: tuple[tuple[str, str], ...]) -> list[tuple[re.Pattern, str]]:
    pats = []
    for fips, name in items:
        short = re.escape(normalize(name.removesuffix(" County")))
        pats.append((re.compile(rf"\b{short}\s+(county|co\.)|\bcondado\s+(de\s+)?{short}\b"), fips))
    return pats


@lru_cache(maxsize=4)
def _place_patterns(items: tuple[tuple[str, str], ...]) -> list[tuple[re.Pattern, str]]:
    # longest first so "east point" wins over "point"
    return [(re.compile(rf"\b{re.escape(p)}\b"), f) for p, f in sorted(items, key=lambda x: -len(x[0]))]


def _find(patterns, norm) -> list[tuple[int, str]]:
    out = []
    for pat, fips in patterns:
        m = pat.search(norm)
        if m:
            out.append((m.start(), fips))
    return out


def resolve(text: str, counties: dict[str, str], places: dict[str, str],
            ambiguous_places: dict[str, str] | None = None,
            georgia_only: bool = False) -> list[str]:
    """Return distinct county FIPS mentioned in text, in order of first appearance.

    places: names unique to Georgia (Gwinnett-area towns etc.), always trusted.
    ambiguous_places: names shared with other states (Columbus, Athens, Rome),
    trusted only with a Georgia cue or a Georgia-only source.
    """
    norm = normalize(text)
    distinct = _find(_place_patterns(tuple(sorted(places.items()))), norm)
    ambiguous = _find(_place_patterns(tuple(sorted((ambiguous_places or {}).items()))), norm)
    county_hits = _find(_county_patterns(tuple(sorted(counties.items()))), norm)

    trusted_context = georgia_only or bool(distinct) or bool(GA_CUE.search(text))
    hits = list(distinct)
    if trusted_context:
        hits.extend(ambiguous)
        hits.extend(county_hits)

    seen, out = set(), []
    for _, fips in sorted(hits):
        if fips not in seen:
            seen.add(fips)
            out.append(fips)
    return out
