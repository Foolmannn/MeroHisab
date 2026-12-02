"""Budget recommendation endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from ...cache import TTLCache
from ...config import Settings
from ...dependencies import get_app_settings, get_cache, get_repository
from ...repositories.base import FinancialRepository
from ...schemas.budget import BudgetData, BudgetRecommendation, BudgetResponse
from ...schemas.common import MONTH_PATTERN
from ...security import CurrentUser, get_current_user
from ...services.budget import recommend_budgets
from ...utils import current_month, next_month, parse_month

router = APIRouter(tags=["budget"])


@router.get("/budgets/recommendations", response_model=BudgetResponse)
def budget_recommendations_endpoint(
    month: str | None = Query(default=None, pattern=MONTH_PATTERN),
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> BudgetResponse:
    target_month = parse_month(month) if month else next_month(current_month())
    result, currency, meta = recommend_budgets(
        repository,
        user.id,
        cache,
        settings,
        month=target_month,
    )
    return BudgetResponse(
        data=BudgetData(
            month=result.month,
            recommendations=[
                BudgetRecommendation(**item.__dict__) for item in result.recommendations
            ],
            total_recommended=result.total_recommended,
            total_income=result.total_income,
            capped=result.capped,
            currency=currency,
        ),
        meta=meta,
    )
