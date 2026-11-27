from datetime import datetime, timezone
from pathlib import Path

import pytest

from tecolote import config as config_mod
from tecolote.core.store import Store

ROOT = Path(__file__).resolve().parent.parent
NOW = datetime(2026, 11, 27, 18, 0, tzinfo=timezone.utc)


@pytest.fixture
def cfg():
    return config_mod.load(ROOT / "config")


@pytest.fixture
def store():
    return Store(":memory:")
