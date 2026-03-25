"""
app/config.py — Centralized application settings.

All knobs (paths, container engine, CORS origins, etc.) live here.
Override any value via environment variables (e.g. JOBS_DIR=/mnt/data/jobs).
"""

import sys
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
    @property
    def base_dir(self) -> Path:
        # Si estamos en PyInstaller, sys._MEIPASS apunta a la carpeta temporal
        if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
            return Path(sys._MEIPASS)
        return Path(__file__).resolve().parents[2]

    @property
    def executable_dir(self) -> Path:
        # Directorio donde reside el ejecutable (o el script main.py)
        if getattr(sys, "frozen", False):
            return Path(sys.executable).parent
        return Path(__file__).resolve().parents[2]

    # Store jobs in the same folder as the executable/project root by default
    # pero fuera del árbol de código de PyInstaller (que es temporal)
    jobs_dir: Path = Path(__file__).resolve().parents[2] / "jobs"

    # Resolved at import time — siempre apunta al script del pipeline dentro del bundle
    pipeline_script: Path = Path(__file__).resolve().parent / "docking" / "pipeline.py"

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
        # Si estamos empaquetados, forzamos jobs_dir a estar junto al ejecutable
        if getattr(sys, "frozen", False):
            self.jobs_dir = self.executable_dir / "jobs"
            self.pipeline_script = self.base_dir / "app" / "docking" / "pipeline.py"
        
        self.jobs_dir.mkdir(parents=True, exist_ok=True)


# Module-level singleton — import this everywhere instead of re-instantiating.
settings = Settings()
