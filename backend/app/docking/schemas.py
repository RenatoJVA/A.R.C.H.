"""
app/docking/schemas.py — Pydantic models for the docking domain.

Separating I/O contracts from internal data structures makes the API
self-documenting and guarantees type-safe serialization at every boundary.
"""

from __future__ import annotations

from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


# ── Enumerations ─────────────────────────────────────────────────────────────

class JobStatus(StrEnum):
    PENDING   = "pending"
    RUNNING   = "running"
    COMPLETED = "completed"
    FAILED    = "failed"
    CANCELLED = "cancelled"


# ── Request schemas ───────────────────────────────────────────────────────────

class DockingParams(BaseModel):
    """Parameters forwarded to the Vina pipeline CLI."""

    times: int = Field(1, ge=1, description="Number of docking repetitions per pair")
    margin: float = Field(1.0, ge=0.0, description="Grid-box margin (Å)")
    num_modes: int = Field(9, ge=1, le=100, description="Max binding modes to generate")
    exhaustiveness: int = Field(8, ge=2, description="Search exhaustiveness (≥ 2)")
    energy_range: float = Field(3.0, ge=0.0, description="Energy range above best (kcal/mol)")
    cpu_per_job: int = Field(4, ge=1, description="CPU cores dedicated to each Vina call")
    parallel_jobs: int = Field(1, ge=1, description="Number of protein-ligand pairs run in parallel")


# ── Response schemas ──────────────────────────────────────────────────────────

class JobResponse(BaseModel):
    """Public view of a docking job returned by the API."""

    id: str
    status: JobStatus
    created_at: str
    started_at: str | None = None
    finished_at: str | None = None
    error: str | None = None
    pid: int | None = None
    params: DockingParams
    proteins: list[str]
    ligands_file: str
    job_dir: str
    log_lines: int = 0

    model_config = {"from_attributes": True}


class JobSummary(BaseModel):
    """Lightweight job representation used in list responses."""

    id: str
    status: JobStatus
    created_at: str
    finished_at: str | None = None
    proteins: list[str]
    ligands_file: str

    model_config = {"from_attributes": True}


class HealthResponse(BaseModel):
    status: str
    time: str


# ── Internal data structure ───────────────────────────────────────────────────

class JobRecord(BaseModel):
    """Internal representation stored in memory — not exposed directly."""

    id: str
    status: JobStatus = JobStatus.PENDING
    created_at: str
    started_at: str | None = None
    finished_at: str | None = None
    error: str | None = None
    pid: int | None = None
    params: dict[str, Any]
    proteins: list[str]
    ligands_file: str
    job_dir: str
