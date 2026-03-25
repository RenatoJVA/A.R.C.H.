"""
app/docking/service.py — Business logic for the docking domain.

This layer owns:
  - Saving uploaded files to the job directory
  - Spawning the pipeline subprocess
  - Translating pipeline output (stdout) → SSE events via the store

The router delegates ALL orchestration here; it only handles HTTP
concerns (parsing multipart, returning responses, raising HTTPException).
"""

from __future__ import annotations

import shutil
import sys
import subprocess
import threading
import uuid
from pathlib import Path

from fastapi import UploadFile

from app.config import settings
from app.core.utils import now_iso
from app.core.exceptions import JobNotFoundError
from app.docking import store
from app.docking.schemas import DockingParams, JobRecord, JobStatus


# ── Job creation ──────────────────────────────────────────────────────────────

async def create_job(
    proteins: list[UploadFile],
    ligands: UploadFile,
    params: DockingParams,
) -> JobRecord:
    """
    Persist uploaded files, register the job, and launch the pipeline
    in a background daemon thread.

    Returns the newly created JobRecord (status = PENDING).
    """
    job_id = str(uuid.uuid4()).split("-")[0]  # 8-char hex prefix
    job_dir = settings.jobs_dir / job_id

    protein_dir = job_dir / "proteins"
    ligands_dir = job_dir / "ligands"
    results_dir = job_dir / "results"
    for d in (protein_dir, ligands_dir, results_dir):
        d.mkdir(parents=True, exist_ok=True)

    # ── Persist uploaded files ───────────────────────────────────────────────
    protein_names: list[str] = []
    for upload in proteins:
        content = await upload.read()
        dest = protein_dir / (upload.filename or f"protein_{len(protein_names)}.pdb")
        dest.write_bytes(content)
        protein_names.append(dest.name)

    ligand_content = await ligands.read()
    lig_path = ligands_dir / "ligands.sdf"
    lig_path.write_bytes(ligand_content)

    # ── Register job record ──────────────────────────────────────────────────
    record = JobRecord(
        id=job_id,
        status=JobStatus.PENDING,
        created_at=now_iso(),
        params=params.model_dump(),
        proteins=protein_names,
        ligands_file=ligands.filename or "ligands.sdf",
        job_dir=str(job_dir),
    )
    store.save_job(record)

    # ── Launch pipeline ──────────────────────────────────────────────────────
    thread = threading.Thread(
        target=_run_pipeline,
        args=(job_id, job_dir, params),
        daemon=True,
    )
    thread.start()

    return record


# ── Job deletion ──────────────────────────────────────────────────────────────

def remove_job(job_id: str) -> None:
    """Delete a job record and its filesystem artifacts."""
    record = store.delete_job(job_id)
    if record is None:
        raise JobNotFoundError(job_id)

    job_dir = Path(record.job_dir)
    if job_dir.exists():
        shutil.rmtree(job_dir, ignore_errors=True)


# ── Pipeline runner (background thread) ───────────────────────────────────────

def _run_pipeline(job_id: str, job_dir: Path, params: DockingParams) -> None:
    """
    Spawn child process and stream its stdout lines
    back to SSE subscribers via the store's broadcast mechanism.
    """
    store.update_job(job_id, status=JobStatus.RUNNING, started_at=now_iso())
    store.broadcast(job_id, f"[NOVA] Job {job_id} started")

    # Determinamos el comando base según si estamos en modo congelado (PyInstaller) o no
    if getattr(sys, "frozen", False):
        base_cmd = [sys.executable, "--pipeline"]
    else:
        # En desarrollo, necesitamos apuntar al script main.py del root del backend
        main_py = Path(__file__).resolve().parents[2] / "main.py"
        base_cmd = [sys.executable, str(main_py), "--pipeline"]

    cmd: list[str] = base_cmd + [
        "--times",            str(params.times),
        "--margin",           str(params.margin),
        "--num-modes",        str(params.num_modes),
        "--exhaustiveness",   str(params.exhaustiveness),
        "--energy-range",     str(params.energy_range),
        "--cpu-per-job",      str(params.cpu_per_job),
        "--parallel-jobs",    str(params.parallel_jobs),
        "--container-engine", settings.container_engine,
        "--container-image",  settings.container_image,
        "--ligands-sdf",      str(job_dir / "ligands" / "ligands.sdf"),
        "--proteins-dir",     str(job_dir / "proteins"),
        "--ligands-dir",      str(job_dir / "ligands"),
        "--results-dir",      str(job_dir / "results"),
    ]

    store.broadcast(job_id, f"[CMD] {' '.join(cmd)}")

    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        store.update_job(job_id, pid=proc.pid)

        if proc.stdout is None:
            raise RuntimeError("Pipeline process stdout is unavailable")
        for raw_line in proc.stdout:
            line = raw_line.rstrip()
            if line:
                store.broadcast(job_id, line)

        proc.wait()

        if proc.returncode == 0:
            store.update_job(job_id, status=JobStatus.COMPLETED, finished_at=now_iso())
            store.broadcast(job_id, "[NOVA] ✓ Pipeline completed successfully")
        else:
            store.update_job(
                job_id,
                status=JobStatus.FAILED,
                finished_at=now_iso(),
                error=f"Exit code {proc.returncode}",
            )
            store.broadcast(job_id, f"[NOVA] ✗ Pipeline failed (exit {proc.returncode})")

    except Exception as exc:  # noqa: BLE001
        store.update_job(
            job_id,
            status=JobStatus.FAILED,
            finished_at=now_iso(),
            error=str(exc),
        )
        store.broadcast(job_id, f"[NOVA] ✗ Unexpected error: {exc}")

    finally:
        store.broadcast_done(job_id)
