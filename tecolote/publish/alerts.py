"""Send an approved alert to the county's ntfy topic.

Topic per county: <prefix>-<fips>, e.g. ga-13113 for Fayette. Subscribers need
no account. Messages carry county, level and a link to the page; nothing else.
"""
from __future__ import annotations

import httpx

from ..fusion.levels import LEVELS

LEVEL_ES = {"moderado": "Moderado", "elevado": "Elevado", "alto": "Alto"}


def topic(prefix: str, fips: str) -> str:
    return f"{prefix}-{fips}"


def send(base_url: str, token: str | None, prefix: str, fips: str, county: str,
         level_n: int, page_url: str) -> None:
    level = LEVEL_ES.get(LEVELS[level_n], LEVELS[level_n])
    headers = {
        "Title": f"{county}: nivel {level}",
        "Priority": "high" if level_n >= 3 else "default",
        "Click": page_url,
        "Tags": "warning",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = (f"Actividad de control migratorio: nivel {level} en el condado de {county}. "
            f"Enforcement activity level {LEVELS[level_n]} in {county} County. {page_url}")
    r = httpx.post(f"{base_url.rstrip('/')}/{topic(prefix, fips)}", content=body.encode(),
                   headers=headers, timeout=15)
    r.raise_for_status()
