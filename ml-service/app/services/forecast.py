"""Forecast orchestration."""

from __future__ import annotations

from ..cache import TTLCache
from ..config import Settings
from ..features.transforms import category_name_map, monthly_series
from ..models.forecaster import ExpenseForecaster, ForecastResult
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta
from .shared import make_cache_key


def forecast_expenses(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    periods: int,
    category_id: str | None,
) -> tuple[ForecastResult, str | None, Meta]:
    categories = repository.get_categories(user_id)

    key = make_cache_key(repository, user_id, "forecast", periods, category_id or "all")

    def build() -> ForecastResult:
        # Fetch only on a cache miss so warm requests skip the table read.
        series = monthly_series(
            repository.get_transactions(user_id),
            tx_type="expense",
            category_id=category_id,
        )
        return ExpenseForecaster().forecast(
            series,
            periods=periods,
            min_months=settings.ml_min_forecast_months,
        )

    result = cache.get_or_create(key, build)

    category_name = category_name_map(categories).get(category_id) if category_id else None
    meta = Meta(
        source=repository.source,
        model_version=ExpenseForecaster.version,
        sample_size=result.months_used,
        insufficient_data=result.insufficient_data,
        warnings=result.warnings,
    )
    return result, category_name, meta
