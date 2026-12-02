"""Helpers shared by the feature services."""

from __future__ import annotations

from typing import Any

from ..repositories.base import FinancialRepository


def make_cache_key(
    repository: FinancialRepository,
    user_id: str,
    feature: str,
    *parts: object,
) -> str:
    version = repository.get_data_version(user_id)
    suffix = ":".join(str(part) for part in parts)
    return f"{repository.source}:{user_id}:{feature}:{version}:{suffix}"


class MemoizingRepository:
    """Per-request read-through cache around a ``FinancialRepository``.

    The insights summary composes three features that each need the same user
    rows. Without this wrapper a cold summary fetches transactions three times,
    the profile three times, and so on. The wrapper is scoped to one request, so
    it never serves stale data across requests — the TTL cache handles that.
    """

    def __init__(self, inner: FinancialRepository) -> None:
        self._inner = inner
        self._values: dict[tuple[Any, ...], Any] = {}

    @property
    def source(self) -> str:
        return self._inner.source

    def _read(self, name: str, *args: Any, **kwargs: Any) -> Any:
        key = (name, args, tuple(sorted(kwargs.items())))
        if key not in self._values:
            self._values[key] = getattr(self._inner, name)(*args, **kwargs)
        return self._values[key]

    def get_transactions(
        self,
        user_id: str,
        *,
        start: str | None = None,
        end: str | None = None,
    ) -> list[dict[str, Any]]:
        return self._read("get_transactions", user_id, start=start, end=end)

    def get_categories(self, user_id: str) -> list[dict[str, Any]]:
        return self._read("get_categories", user_id)

    def get_budgets(
        self,
        user_id: str,
        *,
        month: str | None = None,
    ) -> list[dict[str, Any]]:
        return self._read("get_budgets", user_id, month=month)

    def get_savings_goals(self, user_id: str) -> list[dict[str, Any]]:
        return self._read("get_savings_goals", user_id)

    def get_savings_contributions(
        self,
        user_id: str,
        *,
        goal_id: str | None = None,
    ) -> list[dict[str, Any]]:
        return self._read("get_savings_contributions", user_id, goal_id=goal_id)

    def get_loans(self, user_id: str) -> list[dict[str, Any]]:
        return self._read("get_loans", user_id)

    def get_loan_repayments(self, user_id: str) -> list[dict[str, Any]]:
        return self._read("get_loan_repayments", user_id)

    def get_profile(self, user_id: str) -> dict[str, Any]:
        return self._read("get_profile", user_id)

    def get_data_version(self, user_id: str) -> str:
        return self._read("get_data_version", user_id)
