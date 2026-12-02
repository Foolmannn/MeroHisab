"""Savings goal prediction orchestration."""

from __future__ import annotations

from ..cache import TTLCache
from ..config import Settings
from ..errors import NotFoundError
from ..models.savings import SavingsGoalPredictor, SavingsResult
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta
from .shared import make_cache_key


def predict_savings_goals(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    goal_id: str | None,
    lookback_months: int,
) -> tuple[SavingsResult, str, Meta]:
    # Goals are needed to validate an explicit goal_id before we can cache.
    goals = repository.get_savings_goals(user_id)
    if goal_id is not None:
        goals = [goal for goal in goals if str(goal["id"]) == goal_id]
        if not goals:
            raise NotFoundError("Savings goal not found.")

    currency = repository.get_profile(user_id).get("currency", "रू")

    key = make_cache_key(
        repository,
        user_id,
        "savings-goals",
        lookback_months,
        goal_id or "all",
    )

    def build() -> SavingsResult:
        # Fetch only on a cache miss so warm requests skip the table reads.
        return SavingsGoalPredictor().predict(
            goals,
            repository.get_savings_contributions(user_id, goal_id=goal_id),
            repository.get_transactions(user_id),
            lookback_months=lookback_months,
            currency=currency,
        )

    result = cache.get_or_create(key, build)
    meta = Meta(
        source=repository.source,
        model_version=SavingsGoalPredictor.version,
        sample_size=len(result.goals),
        insufficient_data=result.insufficient_data,
        warnings=result.warnings,
    )
    return result, currency, meta
