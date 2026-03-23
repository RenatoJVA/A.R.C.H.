"""app/core/exceptions.py — Domain exceptions and global error handlers."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class JobNotFoundError(Exception):
    """Raised when a job ID cannot be located in the store."""

    def __init__(self, job_id: str) -> None:
        self.job_id = job_id
        super().__init__(f"Job '{job_id}' not found")


class JobAlreadyRunningError(Exception):
    """Raised when an operation is invalid for a running job."""

    def __init__(self, job_id: str) -> None:
        self.job_id = job_id
        super().__init__(f"Job '{job_id}' is already running")


# ── FastAPI exception handlers ───────────────────────────────────────────────

def register_exception_handlers(app: FastAPI) -> None:
    """Attach global exception handlers to the FastAPI application."""

    @app.exception_handler(JobNotFoundError)
    async def job_not_found_handler(
        _request: Request, exc: JobNotFoundError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=404,
            content={"detail": str(exc)},
        )

    @app.exception_handler(JobAlreadyRunningError)
    async def job_already_running_handler(
        _request: Request, exc: JobAlreadyRunningError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=409,
            content={"detail": str(exc)},
        )
