"""Loads the YAML/CSV config: sources, scoring, keywords, counties, places."""
from __future__ import annotations

import csv
from urllib.parse import quote_plus
from dataclasses import dataclass, field
from pathlib import Path

import yaml


@dataclass(frozen=True)
class ClassRule:
    weight: float      # multiplier on item confidence
    role: str          # starter | corroborator | amplifier
    tau_hours: float   # exponential decay time constant
    retention_hours: float


@dataclass(frozen=True)
class Source:
    id: str
    kind: str          # rss | gnews (Google News search, expanded to an rss url)
    source_class: str
    url: str = ""
    georgia_only: bool = False   # outlet only covers Georgia, so no GA keyword needed
    every_minutes: int = 10
    enabled: bool = True
    query: str = ""      # gnews only
    lang: str = "en"     # gnews only: en | es
    name: str = ""       # shown on the page next to the link; defaults to the id
    link: bool = False   # publish a link to the article/statement. Off by default: data feeds stay unlinked

    def __post_init__(self) -> None:
        if self.kind == "gnews":
            object.__setattr__(self, "url", gnews_url(self.query, self.lang))
            object.__setattr__(self, "kind", "rss")   # frozen dataclass
        if not self.url:
            raise ValueError(f"source {self.id}: no url")


GNEWS = {
    "en": "hl=en-US&gl=US&ceid=US:en",
    "es": "hl=es-419&gl=US&ceid=US:es-419",
}


def gnews_url(query: str, lang: str = "en") -> str:
    """Google News RSS search. Supports site:, OR, quotes and when:Nd."""
    return f"https://news.google.com/rss/search?q={quote_plus(query)}&{GNEWS[lang]}"


@dataclass
class Config:
    classes: dict[str, ClassRule]
    sources: list[Source]
    scoring: dict
    keywords: dict
    counties: dict[str, str]                 # fips -> "Fayette County"
    places: dict[str, str]                   # normalized place -> fips (GA-unique names)
    ambiguous_places: dict[str, str]         # names shared with other states
    metro: list[str] = field(default_factory=list)
    is_287g: set[str] = field(default_factory=set)

    def county_short(self, fips: str) -> str:
        return self.counties[fips].removesuffix(" County")


def load(config_dir: Path) -> Config:
    def y(name: str) -> dict:
        return yaml.safe_load((config_dir / name).read_text()) or {}

    src = y("sources.yaml")
    classes = {k: ClassRule(**v) for k, v in src["classes"].items()}
    sources = [Source(**s) for s in src.get("sources", [])]
    for s in sources:
        if s.source_class not in classes:
            raise ValueError(f"source {s.id}: unknown class {s.source_class}")

    with (config_dir / "ga_counties.csv").open() as f:
        counties = {row["fips"]: row["name"] for row in csv.DictReader(f)}
    by_name = {v.removesuffix(" County").lower(): k for k, v in counties.items()}

    cty = y("counties.yaml")
    def to_fips(names: list[str]) -> list[str]:
        out = []
        for n in names:
            if n.lower() not in by_name:
                raise ValueError(f"unknown county name in counties.yaml: {n}")
            out.append(by_name[n.lower()])
        return out

    from .core.geo import normalize  # local import to avoid cycle
    pl = y("places.yaml")
    def place_map(section: str) -> dict[str, str]:
        out = {}
        for place, county in (pl.get(section) or {}).items():
            if county.lower() not in by_name:
                raise ValueError(f"places.yaml {section}: {place} -> unknown county {county}")
            out[normalize(place)] = by_name[county.lower()]
        return out
    places = place_map("georgia_only")
    ambiguous_places = place_map("shared_names")

    return Config(
        classes=classes,
        sources=sources,
        scoring=src["scoring"],
        keywords=y("keywords.yaml"),
        counties=counties,
        places=places,
        ambiguous_places=ambiguous_places,
        metro=to_fips(cty.get("metro_atlanta", [])),
        is_287g=set(to_fips(cty.get("agreements_287g", []))),
    )
