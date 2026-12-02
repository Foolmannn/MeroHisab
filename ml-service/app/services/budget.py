"""Budget recommendation orchestration."""

from __future__ import annotations

from ..cache import TTLCache
from ..config import Settings
from ..models.budget import BudgetRecommender, BudgetResult
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta
from .shared import make_cache_key


def recommend_budgets(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    month: str,
) -> tuple[BudgetResult, str, Meta]:
    currency = repository.get_profile(user_id).get("currency", "रू")

    key = make_cache_key(repository, user_id, "budget", month, currency)

    def build() -> BudgetResult:
        # Fetch only on a cache miss so warm requests skip the table reads.
        return BudgetRecommender().recommend(
            repository.get_transactions(user_id),
            repository.get_categories(user_id),
            repository.get_budgets(user_id),
            target_month=month,
            min_months=settings.ml_min_budget_months,
            currency=currency,
        )

    result = cache.get_or_create(key, build)
    meta = Meta(
        source=repository.source,
        model_version=BudgetRecommender.version,
        sample_size=len(result.recommendations),
        insufficient_data=result.insufficient_data,
        warnings=result.warnings,
    )
    return result, currency, meta
