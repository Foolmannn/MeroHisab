"""MeroHisab ML service entrypoint."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .api.v1.router import api_router
from .cache import TTLCache
from .config import Settings, get_settings
from .db import Database
from .errors import AppError
from .security import JwtVerifier

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    app.state.cache = TTLCache(settings.ml_cache_ttl_seconds)
    app.state.jwt_verifier = JwtVerifier(settings)
    app.state.database = None

    if settings.database_dsn:
        try:
            app.state.database = Database(settings.database_dsn)
            logger.info("Database pool initialised")
        except Exception:  # pragma: no cover - external service failures
            logger.exception("Could not initialise the database pool")

    yield

    database = getattr(app.state, "database", None)
    if database is not None:
        database.close()


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved = settings or get_settings()
    logging.basicConfig(
        level=resolved.log_level.upper(),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    auth_mode = (
        "debug-user"
        if resolved.ml_allow_debug_user
        and resolved.environment != "production"
        and resolved.ml_debug_user_id
        else "supabase-jwt"
    )
    logger.info(
        "ML service config: environment=%s source=%s auth=%s database=%s cors=%s",
        resolved.environment,
        resolved.ml_default_data_source,
        auth_mode,
        "configured" if resolved.database_dsn else "not-configured",
        ",".join(resolved.cors_origin_list),
    )

    app = FastAPI(
        title="MeroHisab ML Service",
        description="Server-side machine learning for MeroHisab personal finance.",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.state.settings = resolved
    app.state.cache = TTLCache(resolved.ml_cache_ttl_seconds)
    app.state.jwt_verifier = JwtVerifier(resolved)
    app.state.database = None

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )

    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": exc.code,
                    "message": exc.message,
                    "details": exc.details,
                }
            },
        )

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "Unexpected server error.",
                    "details": None,
                }
            },
        )

    app.include_router(api_router, prefix="/api/v1")
    return app


app = create_app()
