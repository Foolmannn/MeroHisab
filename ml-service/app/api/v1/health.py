"""Health, readiness and model-status endpoints."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from ...cache import TTLCache
from ...config import Settings
from ...dependencies import get_app_settings, get_cache, get_repository
from ...repositories.base import FinancialRepository
from ...security import CurrentUser, get_current_user

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request) -> dict[str, Any]:
    settings: Settings = request.app.state.settings
    return {
        "status": "ok",
        "service": "merohisab-ml",
        "version": "0.1.0",
        "environment": settings.environment,
        "database_configured": bool(settings.database_dsn),
    }


@router.get("/readyz")
def readyz(request: Request) -> JSONResponse:
    settings: Settings = request.app.state.settings
    database = getattr(request.app.state, "database", None)
    if database is None:
        database_status = "not_configured"
        ready = True
    else:
        database_status = "ok" if database.ping() else "unreachable"
        ready = database_status == "ok"

    payload = {
        "status": "ok" if ready else "degraded",
        "database": database_status,
        "default_data_source": settings.ml_default_data_source,
        "auth_configured": bool(settings.jwks_url or settings.jwt_secret),
    }
    return JSONResponse(status_code=200 if ready else 503, content=payload)


@router.get("/model-status")
def model_status(
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    settings: Settings = Depends(get_app_settings),
    cache: TTLCache = Depends(get_cache),
) -> dict[str, Any]:
    return {
        "status": "ok",
        "source": repository.source,
        "user_id": user.id,
        "thresholds": {
            "categorizer_min_samples": settings.ml_min_categorizer_samples,
            "forecast_min_months": settings.ml_min_forecast_months,
            "anomaly_min_samples": settings.ml_min_anomaly_samples,
            "budget_min_months": settings.ml_min_budget_months,
            "cluster_min_months": settings.ml_min_cluster_months,
            "health_min_months": settings.ml_min_health_months,
            "savings_lookback_months": settings.ml_savings_lookback_months,
        },
        "data_rows": len(repository.get_transactions(user.id)),
        "cache": cache.describe(),
    }
