"""Financial health score orchestration."""

from __future__ import annotations

from ..cache import TTLCache
from ..config import Settings
from ..models.health import FinancialHealthScorer, HealthResult
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta
from .shared import make_cache_key


def score_financial_health(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    months: int,
) -> tuple[HealthResult, str, Meta]:
    currency = repository.get_profile(user_id).get("currency", "रू")

    key = make_cache_key(repository, user_id, "health-score", months)

    def build() -> HealthResult:
        # Fetch only on a cache miss so warm requests skip the table reads.
        return FinancialHealthScorer().score(
            repository.get_transactions(user_id),
            repository.get_budgets(user_id),
            repository.get_savings_goals(user_id),
            repository.get_savings_contributions(user_id),
            repository.get_loans(user_id),
            repository.get_loan_repayments(user_id),
            months=months,
            min_months=settings.ml_min_health_months,
            currency=currency,
        )

    result = cache.get_or_create(key, build)
    meta = Meta(
        source=repository.source,
        model_version=FinancialHealthScorer.version,
        sample_size=result.period_months,
        insufficient_data=result.insufficient_data,
        warnings=result.warnings,
    )
    return result, currency, meta
