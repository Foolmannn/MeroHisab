"""Expense forecasting endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from ...cache import TTLCache
from ...config import Settings
from ...dependencies import get_app_settings, get_cache, get_repository
from ...repositories.base import FinancialRepository
from ...schemas.forecast import ForecastData, ForecastPoint, ForecastResponse, HistoryPoint
from ...security import CurrentUser, get_current_user
from ...services.forecast import forecast_expenses

router = APIRouter(tags=["forecast"])


@router.get("/forecast/expenses", response_model=ForecastResponse)
def forecast_expenses_endpoint(
    periods: int = Query(default=3, ge=1, le=12),
    category_id: str | None = Query(default=None),
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> ForecastResponse:
    result, category_name, meta = forecast_expenses(
        repository,
        user.id,
        cache,
        settings,
        periods=periods,
        category_id=category_id,
    )
    return ForecastResponse(
        data=ForecastData(
            category_id=category_id,
            category_name=category_name,
            periods=periods,
            history=[HistoryPoint(**point) for point in result.history],
            forecast=[ForecastPoint(**point.__dict__) for point in result.forecast],
            mae=result.mae,
            model=result.model,
        ),
        meta=meta,
    )
