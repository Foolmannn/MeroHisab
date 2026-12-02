from __future__ import annotations

from typing import Any

from app.cache import TTLCache
from app.config import Settings
from app.repositories.synthetic import SyntheticRepository
from app.services.insights import build_insights_summary


class CountingRepository:
    """Wraps a repository and records how often each read is performed."""

    def __init__(self, inner: SyntheticRepository) -> None:
        self._inner = inner
        self.calls: dict[str, int] = {}

    @property
    def source(self) -> str:
        return self._inner.source

    def _count(self, name: str, value: Any) -> Any:
        self.calls[name] = self.calls.get(name, 0) + 1
        return value

    def get_transactions(self, user_id: str, *, start=None, end=None):
        return self._count(
            "get_transactions",
            self._inner.get_transactions(user_id, start=start, end=end),
        )

    def get_categories(self, user_id: str):
        return self._count("get_categories", self._inner.get_categories(user_id))

    def get_budgets(self, user_id: str, *, month=None):
        return self._count("get_budgets", self._inner.get_budgets(user_id, month=month))

    def get_savings_goals(self, user_id: str):
        return self._count("get_savings_goals", self._inner.get_savings_goals(user_id))

    def get_savings_contributions(self, user_id: str, *, goal_id=None):
        return self._count(
            "get_savings_contributions",
            self._inner.get_savings_contributions(user_id, goal_id=goal_id),
        )

    def get_loans(self, user_id: str):
        return self._count("get_loans", self._inner.get_loans(user_id))

    def get_loan_repayments(self, user_id: str):
        return self._count(
            "get_loan_repayments", self._inner.get_loan_repayments(user_id)
        )

    def get_profile(self, user_id: str):
        return self._count("get_profile", self._inner.get_profile(user_id))

    def get_data_version(self, user_id: str) -> str:
        return self._count(
            "get_data_version", self._inner.get_data_version(user_id)
        )


def test_summary_fetches_each_table_once_then_serves_from_cache(settings: Settings):
    user_id = "00000000-0000-0000-0000-000000000001"
    inner = SyntheticRepository(
        user_id,
        seed=settings.ml_synthetic_seed,
        months=settings.ml_synthetic_months,
    )
    repository = CountingRepository(inner)
    cache = TTLCache(ttl_seconds=60)

    first, _ = build_insights_summary(
        repository,
        user_id,
        cache,
        settings,
        months=12,
        clusters=None,
        health_months=6,
        savings_lookback_months=3,
    )

    # The three features share one request-scoped read of each table.
    assert repository.calls["get_transactions"] == 1
    assert repository.calls["get_profile"] == 1
    assert repository.calls["get_categories"] == 1
    assert repository.calls["get_budgets"] == 1
    assert repository.calls["get_savings_goals"] == 1
    assert repository.calls["get_savings_contributions"] == 1
    assert repository.calls["get_loans"] == 1
    assert repository.calls["get_loan_repayments"] == 1

    second, _ = build_insights_summary(
        repository,
        user_id,
        cache,
        settings,
        months=12,
        clusters=None,
        health_months=6,
        savings_lookback_months=3,
    )

    # A warm summary only needs the data-version check.
    assert second is first
    assert repository.calls["get_transactions"] == 1
    assert repository.calls["get_profile"] == 1
    assert repository.calls["get_data_version"] == 2
