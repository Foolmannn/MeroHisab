"""FastAPI dependencies: settings, cache, authenticated user, data source."""

from __future__ import annotations

from typing import Literal

from fastapi import Depends, Query, Request

from .cache import TTLCache
from .config import Settings
from .errors import UpstreamError
from .repositories.base import FinancialRepository
from .repositories.postgres import PostgresRepository
from .repositories.synthetic import SyntheticRepository
from .security import CurrentUser, get_current_user

DataSourceQuery = Literal["synthetic", "live"] | None


def get_cache(request: Request) -> TTLCache:
    return request.app.state.cache


def get_app_settings(request: Request) -> Settings:
    """Return the settings bound to this app instance (not the env cache)."""
    return request.app.state.settings


def get_repository(
    request: Request,
    source: DataSourceQuery = Query(
        default=None,
        description="Data source. Defaults to ML_DEFAULT_DATA_SOURCE.",
    ),
    user: CurrentUser = Depends(get_current_user),
    settings: Settings = Depends(get_app_settings),
) -> FinancialRepository:
    chosen = source or settings.ml_default_data_source
    if chosen == "synthetic":
        return SyntheticRepository(
            user.id,
            seed=settings.ml_synthetic_seed,
            months=settings.ml_synthetic_months,
        )

    database = getattr(request.app.state, "database", None)
    if database is None:
        raise UpstreamError(
            "Live data source is not configured. Set DATABASE_URL (Supabase pooler)."
        )
    return PostgresRepository(database)
