"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

PLACEHOLDER_VALUES = {
    "",
    "your_gemini_api_key_here",
    "your_google_maps_api_key_here",
    "changeme",
    "replace_me",
}


def _load_dotenv_if_present() -> None:
    """Load simple KEY=VALUE lines from workspace .env if present and unset."""
    root_dir = Path(__file__).resolve().parents[2]
    env_path = root_dir / ".env"
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def _is_configured_secret(value: str | None) -> bool:
    if not value:
        return False
    return value.strip().lower() not in PLACEHOLDER_VALUES


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for RescueLens AI backend."""

    app_name: str
    demo_mode: bool
    gemini_api_key: str | None
    gemini_model: str
    google_maps_configured: bool
    allowed_origins: list[str]
    max_upload_mb: int
    frame_sample_stride: int
    storage_provider: str

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def gemini_enabled(self) -> bool:
        return _is_configured_secret(self.gemini_api_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Load settings once per process."""
    _load_dotenv_if_present()

    raw_origins = os.getenv(
        "RESCUELENS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    )
    allowed_origins = [
        origin.strip()
        for origin in raw_origins.split(",")
        if origin.strip() and origin.strip() != "*"
    ]
    if not allowed_origins:
        allowed_origins = ["http://localhost:5173"]

    gemini_key = os.getenv("GEMINI_API_KEY")
    maps_key = os.getenv("GOOGLE_MAPS_API_KEY") or os.getenv("VITE_GOOGLE_MAPS_API_KEY")

    try:
        max_upload_mb = max(1, min(250, int(os.getenv("MAX_UPLOAD_MB", "50"))))
    except ValueError:
        max_upload_mb = 50

    try:
        frame_stride = max(1, min(60, int(os.getenv("FRAME_SAMPLE_STRIDE", "10"))))
    except ValueError:
        frame_stride = 10

    return Settings(
        app_name="RescueLens AI",
        demo_mode=os.getenv("RESCUELENS_DEMO_MODE", "true").lower() in {"1", "true", "yes"},
        gemini_api_key=gemini_key if _is_configured_secret(gemini_key) else None,
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
        google_maps_configured=_is_configured_secret(maps_key),
        allowed_origins=allowed_origins,
        max_upload_mb=max_upload_mb,
        frame_sample_stride=frame_stride,
        storage_provider=os.getenv("STORAGE_PROVIDER", "local_json"),
    )
