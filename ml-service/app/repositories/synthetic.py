"""Synthetic, per-user data repository used for development and tests."""

from __future__ import annotations

import hashlib
from typing import Any

from ..services.synthetic import generate_dataset


class SyntheticRepository:
    source = "synthetic"

    def __init__(
        self,
        user_id: str,
        *,
        seed: int = 42,
        months: int = 18,
        end_month: str | None = None,
    ) -> None:
        digest = hashlib.sha256(user_id.encode("utf-8")).hexdigest()
        # Different users get different data, but the same user always gets the
        # same data for a given seed.
        self._seed = (int(seed) + int(digest[:8], 16)) % (2**32)
        self._months = months
        self._dataset = generate_dataset(
            seed=self._seed,
            months=months,
            end_month=end_month,
        )

    def get_transactions(
        self,
        user_id: str,
        *,
        start: str | None = None,
        end: str | None = None,
    ) -> list[dict[str, Any]]:
        rows = self._dataset["transactions"]
        if start:
            rows = [row for row in rows if row["date"] >= start]
        if end:
            rows = [row for row in rows if row["date"] <= end]
        return rows

    def get_categories(self, user_id: str) -> list[dict[str, Any]]:
        return self._dataset["categories"]

    def get_budgets(self, user_id: str, *, month: str | None = None) -> list[dict[str, Any]]:
        rows = self._dataset["budgets"]
        if month:
            rows = [row for row in rows if row["month"] == month[:7]]
        return rows

    def get_savings_goals(self, user_id: str) -> list[dict[str, Any]]:
        return self._dataset["savings_goals"]

    def get_savings_contributions(
        self,
        user_id: str,
        *,
        goal_id: str | None = None,
    ) -> list[dict[str, Any]]:
        rows = self._dataset["savings_contributions"]
        if goal_id:
            rows = [row for row in rows if row["goal_id"] == goal_id]
        return rows

    def get_loans(self, user_id: str) -> list[dict[str, Any]]:
        return self._dataset["loans"]

    def get_loan_repayments(self, user_id: str) -> list[dict[str, Any]]:
        return self._dataset["loan_repayments"]

    def get_profile(self, user_id: str) -> dict[str, Any]:
        return {"id": user_id, "currency": "रू"}

    def get_data_version(self, user_id: str) -> str:
        dataset = self._dataset
        return (
            f"synthetic:{self._seed}:{self._months}:{dataset['end_month']}:"
            f"{len(dataset['transactions'])}:{len(dataset['savings_goals'])}:"
            f"{len(dataset['savings_contributions'])}:{len(dataset['loans'])}:"
            f"{len(dataset['loan_repayments'])}"
        )
