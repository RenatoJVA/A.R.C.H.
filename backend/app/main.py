"""
app/main.py — FastAPI application factory.

Import `app` from here in tests or via ASGI servers.
All configuration happens here; no logic lives at this level.
"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.core.exceptions import register_exception_handlers
from app.core.utils import now_iso
from app.docking.router import router as docking_router
from app.docking.schemas import HealthResponse


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Application lifespan: startup → yield → shutdown."""
    settings.jobs_dir.mkdir(parents=True, exist_ok=True)
    yield
    # Future cleanup (e.g. close DB connections) goes here


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.api_title,
        version=settings.api_version,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)
    app.include_router(docking_router)

    @app.get("/api/health", response_model=HealthResponse, tags=["Health"])
    async def health() -> HealthResponse:
        return HealthResponse(status="ok", time=now_iso())

    return app


app = create_app()
