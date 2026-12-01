"""Runtime settings from environment variables (optionally loaded from a .env file).

Everything secret or host-specific lives here; everything about sources and
scoring lives in config/*.yaml.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def load_dotenv(path: Path) -> None:
    """Minimal .env loader: KEY=VALUE lines, # comments. Existing env wins."""
    if not path.is_file():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


@dataclass(frozen=True)
class Settings:
    db_path: Path
    public_dir: Path
    config_dir: Path
    user_agent: str
    anthropic_api_key: str | None
    llm_model: str
    ntfy_base_url: str | None
    ntfy_token: str | None
    r2_account_id: str | None = None
    r2_bucket: str | None = None
    r2_access_key_id: str | None = None
    r2_secret_access_key: str | None = None

    @property
    def r2_enabled(self) -> bool:
        return all((self.r2_account_id, self.r2_bucket, self.r2_access_key_id, self.r2_secret_access_key))

    @classmethod
    def from_env(cls) -> "Settings":
        load_dotenv(Path(os.environ.get("TECOLOTE_ENV_FILE", REPO_ROOT / ".env")))
        env = os.environ.get
        return cls(
            db_path=Path(env("TECOLOTE_DB", REPO_ROOT / "var" / "tecolote.db")),
            public_dir=Path(env("TECOLOTE_PUBLIC_DIR", REPO_ROOT / "web")),
            config_dir=Path(env("TECOLOTE_CONFIG_DIR", REPO_ROOT / "config")),
            user_agent=env("TECOLOTE_USER_AGENT", "tecolote/0.1 (contact: set TECOLOTE_USER_AGENT)"),
            anthropic_api_key=env("ANTHROPIC_API_KEY") or None,
            llm_model=env("TECOLOTE_LLM_MODEL", "claude-haiku-5-5"),
            ntfy_base_url=env("NTFY_BASE_URL") or None,
            ntfy_token=env("NTFY_TOKEN") or None,
            r2_account_id=env("R2_ACCOUNT_ID") or None,
            r2_bucket=env("R2_BUCKET") or None,
            r2_access_key_id=env("R2_ACCESS_KEY_ID") or None,
            r2_secret_access_key=env("R2_SECRET_ACCESS_KEY") or None,
        )
