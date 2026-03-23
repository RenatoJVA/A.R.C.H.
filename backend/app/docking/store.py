"""
app/docking/store.py — In-memory job repository + SSE event bus.

Responsibilities:
  - CRUD for JobRecord objects (jobs dict)
  - Append-only log store per job (job_logs dict)
  - Fan-out broadcaster for Server-Sent Events (job_events dict)

Note: This is intentionally kept as a simple in-memory store.  For
production you would swap the dicts for a real database and a message
broker (e.g. Redis pub/sub) without touching the service or router layers.
"""

from __future__ import annotations

import asyncio
from typing import Any

from app.docking.schemas import JobRecord, JobStatus


# ── State ────────────────────────────────────────────────────────────────────

_jobs: dict[str, JobRecord] = {}
_job_logs: dict[str, list[str]] = {}
_job_events: dict[str, list[asyncio.Queue[str | None]]] = {}


# ── CRUD helpers ──────────────────────────────────────────────────────────────

def get_job(job_id: str) -> JobRecord | None:
    return _jobs.get(job_id)


def get_all_jobs() -> list[JobRecord]:
    return list(_jobs.values())


def save_job(record: JobRecord) -> None:
    _jobs[record.id] = record
    _job_logs.setdefault(record.id, [])
    _job_events.setdefault(record.id, [])


def update_job(job_id: str, **kwargs: Any) -> None:  # noqa: ANN401
    """Patch fields on an existing record in-place."""
    record = _jobs.get(job_id)
    if record is None:
        return
    updated = record.model_copy(update=kwargs)
    _jobs[job_id] = updated


def delete_job(job_id: str) -> JobRecord | None:
    """Remove a job and all associated state; returns the removed record."""
    record = _jobs.pop(job_id, None)
    _job_logs.pop(job_id, None)
    _job_events.pop(job_id, None)
    return record


# ── Log access ────────────────────────────────────────────────────────────────

def get_logs(job_id: str) -> list[str]:
    return _job_logs.get(job_id, [])


# ── SSE broadcasting ─────────────────────────────────────────────────────────

def broadcast(job_id: str, message: str) -> None:
    """Append *message* to the job log and push it to all SSE subscribers."""
    _job_logs.setdefault(job_id, []).append(message)
    for queue in _job_events.get(job_id, []):
        try:
            queue.put_nowait(message)
        except asyncio.QueueFull:
            pass


def broadcast_done(job_id: str) -> None:
    """Signal end-of-stream (sentinel ``None``) to all SSE subscribers."""
    for queue in _job_events.get(job_id, []):
        try:
            queue.put_nowait(None)
        except asyncio.QueueFull:
            pass


def subscribe(job_id: str, queue: asyncio.Queue[str | None]) -> None:
    """Register *queue* as a live subscriber for SSE events."""
    _job_events.setdefault(job_id, []).append(queue)


def unsubscribe(job_id: str, queue: asyncio.Queue[str | None]) -> None:
    """Remove *queue* from the live subscriber list."""
    subscribers = _job_events.get(job_id, [])
    if queue in subscribers:
        subscribers.remove(queue)


def is_terminal(job_id: str) -> bool:
    """Return True if the job has reached a terminal state."""
    record = _jobs.get(job_id)
    if record is None:
        return True
    return record.status in (
        JobStatus.COMPLETED,
        JobStatus.FAILED,
        JobStatus.CANCELLED,
    )
