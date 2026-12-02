"""Unusual-spending endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from ...cache import TTLCache
from ...config import Settings
from ...dependencies import get_app_settings, get_cache, get_repository
from ...repositories.base import FinancialRepository
from ...schemas.anomaly import AnomalyData, AnomalyItem, AnomalyResponse
from ...security import CurrentUser, get_current_user
from ...services.anomaly import detect_anomalies

router = APIRouter(tags=["anomaly"])


@router.get("/anomalies", response_model=AnomalyResponse)
def anomalies_endpoint(
    lookback_days: int = Query(default=90, ge=0, le=3650),
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> AnomalyResponse:
    result, meta = detect_anomalies(
        repository,
        user.id,
        cache,
        settings,
        lookback_days=lookback_days,
    )
    return AnomalyResponse(
        data=AnomalyData(
            anomalies=[AnomalyItem(**item.__dict__) for item in result.items],
            checked=result.checked,
            lookback_days=lookback_days,
        ),
        meta=meta,
    )
