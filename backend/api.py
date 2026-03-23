#!/usr/bin/env python3
"""
api.py — FastAPI REST API for the NOVA Docking pipeline.

Endpoints:
  POST /api/jobs            — Create & start a docking job
  GET  /api/jobs            — List all jobs
  GET  /api/jobs/{id}       — Get job status / details
  GET  /api/jobs/{id}/logs  — SSE stream of live logs
  DELETE /api/jobs/{id}     — Cancel / delete a job
  GET  /api/jobs/{id}/results — Download results as zip
"""

import asyncio
import io
import json
import shutil
import sys
import threading
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

# ── Paths ────────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).parent
DOCKING_DIR = BASE_DIR / "Docking"
# Move jobs outside backend folder to prevent Uvicorn reload loops
JOBS_DIR = BASE_DIR.parent / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)

# ── In-memory job store ───────────────────────────────────────────────────────
jobs: dict[str, dict[str, Any]] = {}
job_logs: dict[str, list[str]] = {}
job_events: dict[str, list[asyncio.Queue]] = {}

# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(title="NOVA Docking API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Helpers ───────────────────────────────────────────────────────────────────
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def broadcast(job_id: str, message: str) -> None:
    """Append log line and push to all SSE subscribers."""
    job_logs.setdefault(job_id, []).append(message)
    for queue in job_events.get(job_id, []):
        try:
            queue.put_nowait(message)
        except asyncio.QueueFull:
            pass


def update_job(job_id: str, **kwargs) -> None:
    if job_id in jobs:
        jobs[job_id].update(kwargs)


# ── Pipeline runner (background thread) ──────────────────────────────────────
def run_pipeline(job_id: str, job_dir: Path, params: dict) -> None:
    """Run vina_parallel.py as a subprocess, streaming its output."""
    import subprocess

    update_job(job_id, status="running", started_at=now_iso())
    broadcast(job_id, f"[NOVA] Job {job_id} iniciado")

    cmd = [
        sys.executable,
        str(DOCKING_DIR / "vina_parallel.py"),
        "--times", str(params.get("times", 1)),
        "--margin", str(params.get("margin", 1)),
        "--num-modes", str(params.get("num_modes", 9)),
        "--exhaustiveness", str(params.get("exhaustiveness", 8)),
        "--energy-range", str(params.get("energy_range", 3)),
        "--cpu-per-job", str(params.get("cpu_per_job", 4)),
        "--parallel-jobs", str(params.get("parallel_jobs", 1)),
        "--ligands-sdf", str(job_dir / "ligands" / "ligands.sdf"),
        "--proteins-dir", str(job_dir / "proteins"),
        "--ligands-dir", str(job_dir / "ligands"),
        "--results-dir", str(job_dir / "results"),
    ]

    broadcast(job_id, f"[CMD] {' '.join(cmd)}")

    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        jobs[job_id]["pid"] = proc.pid

        for line in proc.stdout:
            line = line.rstrip()
            if line:
                broadcast(job_id, line)

        proc.wait()

        if proc.returncode == 0:
            update_job(job_id, status="completed", finished_at=now_iso())
            broadcast(job_id, "[NOVA] ✓ Pipeline completado exitosamente")
        else:
            update_job(
                job_id,
                status="failed",
                finished_at=now_iso(),
                error=f"Exit code {proc.returncode}",
            )
            broadcast(job_id, f"[NOVA] ✗ Pipeline falló con código {proc.returncode}")

    except Exception as exc:
        update_job(job_id, status="failed", finished_at=now_iso(), error=str(exc))
        broadcast(job_id, f"[NOVA] ✗ Error inesperado: {exc}")

    # Signal end of stream to all subscribers
    for queue in job_events.get(job_id, []):
        try:
            queue.put_nowait(None)  # sentinel
        except asyncio.QueueFull:
            pass


# ── Endpoints ─────────────────────────────────────────────────────────────────
@app.get("/api/health")
async def health():
    return {"status": "ok", "time": now_iso()}


@app.post("/api/jobs", status_code=201)
async def create_job(
    proteins: list[UploadFile] = File(...),
    ligands: UploadFile = File(...),
    times: int = Form(1),
    margin: float = Form(1.0),
    num_modes: int = Form(9),
    exhaustiveness: int = Form(8),
    energy_range: float = Form(3.0),
    cpu_per_job: int = Form(4),
    parallel_jobs: int = Form(1),
):
    if not proteins:
        raise HTTPException(400, "Se requiere al menos una proteína (.pdb / .pdbqt)")
    if ligands.filename and not ligands.filename.endswith(".sdf"):
        raise HTTPException(400, "El archivo de ligandos debe ser .sdf")

    job_id = str(uuid.uuid4())[:8]
    job_dir = JOBS_DIR / job_id
    (job_dir / "proteins").mkdir(parents=True, exist_ok=True)
    (job_dir / "ligands").mkdir(parents=True, exist_ok=True)
    (job_dir / "results").mkdir(parents=True, exist_ok=True)

    # Save uploaded files
    for prot in proteins:
        dest = job_dir / "proteins" / prot.filename
        with open(dest, "wb") as f:
            f.write(await prot.read())

    lig_dest = job_dir / "ligands" / "ligands.sdf"
    with open(lig_dest, "wb") as f:
        f.write(await ligands.read())

    params = {
        "times": times,
        "margin": margin,
        "num_modes": num_modes,
        "exhaustiveness": exhaustiveness,
        "energy_range": energy_range,
        "cpu_per_job": cpu_per_job,
        "parallel_jobs": parallel_jobs,
    }

    jobs[job_id] = {
        "id": job_id,
        "status": "pending",
        "created_at": now_iso(),
        "started_at": None,
        "finished_at": None,
        "error": None,
        "pid": None,
        "params": params,
        "proteins": [p.filename for p in proteins],
        "ligands_file": ligands.filename,
        "job_dir": str(job_dir),
    }
    job_logs[job_id] = []
    job_events[job_id] = []

    # Launch background thread
    thread = threading.Thread(
        target=run_pipeline,
        args=(job_id, job_dir, params),
        daemon=True,
    )
    thread.start()

    return jobs[job_id]


@app.get("/api/jobs")
async def list_jobs():
    return list(jobs.values())


@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str):
    if job_id not in jobs:
        raise HTTPException(404, f"Job '{job_id}' no encontrado")
    job = dict(jobs[job_id])
    job["log_lines"] = len(job_logs.get(job_id, []))
    return job


@app.delete("/api/jobs/{job_id}", status_code=204)
async def delete_job(job_id: str):
    if job_id not in jobs:
        raise HTTPException(404, f"Job '{job_id}' no encontrado")
    job = jobs.pop(job_id, None)
    job_logs.pop(job_id, None)
    job_events.pop(job_id, None)
    # Remove job directory
    if job:
        jdir = Path(job["job_dir"])
        if jdir.exists():
            shutil.rmtree(jdir, ignore_errors=True)


@app.get("/api/jobs/{job_id}/logs")
async def stream_logs(job_id: str):
    """Server-Sent Events stream – delivers log lines as they are produced."""
    if job_id not in jobs:
        raise HTTPException(404, f"Job '{job_id}' no encontrado")

    async def event_generator():
        # First, send existing logs
        for line in job_logs.get(job_id, []):
            yield f"data: {json.dumps(line)}\n\n"

        # If job is already finished, close
        if jobs.get(job_id, {}).get("status") in ("completed", "failed", "cancelled"):
            yield "data: [DONE]\n\n"
            return

        # Subscribe to live events
        queue: asyncio.Queue = asyncio.Queue(maxsize=500)
        job_events.setdefault(job_id, []).append(queue)

        try:
            while True:
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=30)
                except asyncio.TimeoutError:
                    yield ": ping\n\n"  # keep-alive
                    continue

                if msg is None:  # sentinel
                    yield "data: [DONE]\n\n"
                    break

                yield f"data: {json.dumps(msg)}\n\n"
        finally:
            if queue in job_events.get(job_id, []):
                job_events[job_id].remove(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/jobs/{job_id}/results")
async def download_results(job_id: str):
    """Download all results as a ZIP archive."""
    if job_id not in jobs:
        raise HTTPException(404, f"Job '{job_id}' no encontrado")

    job = jobs[job_id]
    results_dir = Path(job["job_dir"]) / "results"

    if not results_dir.exists() or not any(results_dir.rglob("*")):
        raise HTTPException(404, "No hay resultados disponibles aún")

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


if __name__ == "__main__":
    uvicorn.run("api:app", host="0.0.0.0", port=8000, reload=True)
