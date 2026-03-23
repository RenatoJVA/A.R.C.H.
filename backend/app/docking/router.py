"""
app/docking/router.py — HTTP layer for the docking domain.

This module is ONLY responsible for:
  - Parsing HTTP requests (multipart, form data, path params)
  - Delegating to the service layer
  - Translating domain exceptions → HTTP responses
  - Returning typed Pydantic responses

No business logic lives here.
"""

from __future__ import annotations

import asyncio
import io
import json
import zipfile
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from app.core.exceptions import JobNotFoundError
from app.docking import service, store
from app.docking.schemas import (
    DockingParams,
    JobResponse,
    JobStatus,
)

router = APIRouter(prefix="/api/jobs", tags=["Docking Jobs"])


# ── POST /api/jobs ────────────────────────────────────────────────────────────

@router.post("", response_model=JobResponse, status_code=201)
async def create_job(
    proteins: list[UploadFile] = File(..., description="Receptor files (.pdb / .pdbqt)"),
    ligands:  UploadFile       = File(..., description="Multi-molecule ligand file (.sdf)"),
    # Docking parameters as individual form fields (OpenAPI-friendly)
    times:           int   = Form(1),
    margin:          float = Form(1.0),
    num_modes:       int   = Form(9),
    exhaustiveness:  int   = Form(8),
    energy_range:    float = Form(3.0),
    cpu_per_job:     int   = Form(4),
    parallel_jobs:   int   = Form(1),
) -> JobResponse:
    if not proteins:
        raise HTTPException(400, "At least one protein file (.pdb / .pdbqt) is required")
    if ligands.filename and not ligands.filename.endswith(".sdf"):
        raise HTTPException(400, "Ligand file must be in SDF format (.sdf)")

    params = DockingParams(
        times=times,
        margin=margin,
        num_modes=num_modes,
        exhaustiveness=exhaustiveness,
        energy_range=energy_range,
        cpu_per_job=cpu_per_job,
        parallel_jobs=parallel_jobs,
    )

    record = await service.create_job(proteins, ligands, params)
    return _to_response(record.id)


# ── GET /api/jobs ─────────────────────────────────────────────────────────────

@router.get("", response_model=list[JobResponse])
async def list_jobs() -> list[JobResponse]:
    return [_to_response(r.id) for r in store.get_all_jobs()]


# ── GET /api/jobs/{job_id} ────────────────────────────────────────────────────

@router.get("/{job_id}", response_model=JobResponse)
async def get_job(job_id: str) -> JobResponse:
    record = store.get_job(job_id)
    if record is None:
        raise JobNotFoundError(job_id)
    return _to_response(job_id)


# ── DELETE /api/jobs/{job_id} ─────────────────────────────────────────────────

@router.delete("/{job_id}", status_code=204)
async def delete_job(job_id: str) -> None:
    try:
        service.remove_job(job_id)
    except JobNotFoundError:
        raise HTTPException(404, f"Job '{job_id}' not found")


# ── GET /api/jobs/{job_id}/logs  (SSE) ───────────────────────────────────────

@router.get("/{job_id}/logs", response_class=StreamingResponse)
async def stream_logs(job_id: str) -> StreamingResponse:
    """
    Server-Sent Events stream.

    Delivers historical log lines first, then subscribes to live events
    until the pipeline signals completion (sentinel ``None``).
    Keep-alive pings are sent every 30 s to prevent proxy timeouts.
    """
    if store.get_job(job_id) is None:
        raise HTTPException(404, f"Job '{job_id}' not found")

    async def event_generator():
        # 1. Replay existing log history
        for line in store.get_logs(job_id):
            yield f"data: {json.dumps(line)}\n\n"

        # 2. If job is already done, close immediately
        if store.is_terminal(job_id):
            yield "data: [DONE]\n\n"
            return

        # 3. Subscribe to live events
        queue: asyncio.Queue[str | None] = asyncio.Queue(maxsize=500)
        store.subscribe(job_id, queue)

        try:
            while True:
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=30)
                except asyncio.TimeoutError:
                    yield ": ping\n\n"   # keep-alive comment
                    continue

                if msg is None:          # sentinel → stream finished
                    yield "data: [DONE]\n\n"
                    break

                yield f"data: {json.dumps(msg)}\n\n"
        finally:
            store.unsubscribe(job_id, queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ── GET /api/jobs/{job_id}/results ───────────────────────────────────────────

@router.get("/{job_id}/results")
async def download_results(job_id: str) -> StreamingResponse:
    """Download all docking results as a ZIP archive."""
    record = store.get_job(job_id)
    if record is None:
        raise HTTPException(404, f"Job '{job_id}' not found")

    results_dir = Path(record.job_dir) / "results"
    if not results_dir.exists() or not any(results_dir.rglob("*")):
        raise HTTPException(404, "No results available yet")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for file in results_dir.rglob("*"):
            if file.is_file():
                zf.write(file, file.relative_to(results_dir))
    buf.seek(0)

    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=results_{job_id}.zip"},
    )


# ── Internal helpers ──────────────────────────────────────────────────────────

def _to_response(job_id: str) -> JobResponse:
    """Build a JobResponse from the current store state."""
    record = store.get_job(job_id)
    if record is None:
        raise JobNotFoundError(job_id)

    return JobResponse(
        **record.model_dump(exclude={"params"}),
        params=DockingParams(**record.params),
        log_lines=len(store.get_logs(job_id)),
    )
