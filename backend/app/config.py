"""
app/config.py — Centralized application settings.

All knobs (paths, container engine, CORS origins, etc.) live here.
Override any value via environment variables (e.g. JOBS_DIR=/mnt/data/jobs).
"""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── API metadata ────────────────────────────────────────────────────────
    api_title: str = "NOVA Docking API"
    api_version: str = "1.0.0"

    # ── Paths ───────────────────────────────────────────────────────────────
    # Store jobs outside the backend tree to prevent Uvicorn reload loops
    jobs_dir: Path = Path(__file__).resolve().parents[2] / "jobs"

    # Resolved at import time — always points to the pipeline script
    pipeline_script: Path = (
        Path(__file__).resolve().parent / "docking" / "pipeline.py"
    )

    # ── Container engine ────────────────────────────────────────────────────
    container_engine: str = "podman"   # "podman" | "docker"
    container_image: str = "vina:latest"

    # ── CORS ────────────────────────────────────────────────────────────────
    cors_origins: list[str] = ["*"]

    # ── Docking defaults ────────────────────────────────────────────────────
    default_times: int = 1000
    default_margin: float = 1.0
    default_num_modes: int = 30
    default_exhaustiveness: int = 10
    default_energy_range: float = 3.0
    default_cpu_per_job: int = 8
    default_parallel_jobs: int = 4

    def model_post_init(self, __context) -> None:  # noqa: ANN001
        """Ensure critical directories exist after settings are loaded."""
        self.jobs_dir.mkdir(parents=True, exist_ok=True)


# Module-level singleton — import this everywhere instead of re-instantiating.
settings = Settings()
