"""Repository interface shared by live and synthetic data sources."""

from __future__ import annotations

from typing import Any, Literal, Protocol


class FinancialRepository(Protocol):
    source: Literal["synthetic", "live"]

    def get_transactions(
        self,
        user_id: str,
        *,
        start: str | None = None,
        end: str | None = None,
    ) -> list[dict[str, Any]]: ...

    def get_categories(self, user_id: str) -> list[dict[str, Any]]: ...

    def get_budgets(self, user_id: str, *, month: str | None = None) -> list[dict[str, Any]]: ...

    def get_savings_goals(self, user_id: str) -> list[dict[str, Any]]: ...

    def get_savings_contributions(
        self,
        user_id: str,
        *,
        goal_id: str | None = None,
    ) -> list[dict[str, Any]]: ...

    def get_loans(self, user_id: str) -> list[dict[str, Any]]: ...

    def get_loan_repayments(self, user_id: str) -> list[dict[str, Any]]: ...

    def get_profile(self, user_id: str) -> dict[str, Any]: ...

    def get_data_version(self, user_id: str) -> str: ...
