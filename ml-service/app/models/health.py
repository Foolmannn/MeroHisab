"""Financial health score.

Six explainable components are weighted and combined. Components without data
(budgets, loans, savings goals) are dropped and the remaining weights are
renormalised, so a user who only tracks transactions is not punished for
features they have not started using.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np

from ..features.transforms import completed_month_totals, completed_month_window
from ..utils import clamp

COMPONENT_WEIGHTS: dict[str, float] = {
    "savings_rate": 0.25,
    "budget_adherence": 0.20,
    "expense_stability": 0.15,
    "debt_service": 0.15,
    "savings_buffer": 0.15,
    "savings_momentum": 0.10,
}

COMPONENT_LABELS: dict[str, str] = {
    "savings_rate": "Savings rate",
    "budget_adherence": "Budget adherence",
    "expense_stability": "Expense stability",
    "debt_service": "Debt service",
    "savings_buffer": "Savings buffer",
    "savings_momentum": "Savings momentum",
}


@dataclass
class HealthComponent:
    key: str
    label: str
    score: float
    weight: float
    weight_used: float
    value: float
    status: str
    explanation: str


@dataclass
class HealthResult:
    score: float = 0.0
    grade: str = "F"
    status: str = "No data"
    period_months: int = 0
    components: list[HealthComponent] = field(default_factory=list)
    currency: str = "रू"
    insufficient_data: bool = True
    warnings: list[str] = field(default_factory=list)


def _status(score: float) -> str:
    if score >= 75:
        return "good"
    if score >= 50:
        return "fair"
    return "poor"


def _grade(score: float) -> str:
    if score >= 85:
        return "A"
    if score >= 70:
        return "B"
    if score >= 55:
        return "C"
    if score >= 40:
        return "D"
    return "F"


def _overall_status(score: float) -> str:
    if score >= 80:
        return "Strong"
    if score >= 60:
        return "Stable"
    if score >= 40:
        return "Needs attention"
    return "At risk"


class FinancialHealthScorer:
    version = "financial-health-v1"

    def score(
        self,
        transactions: list[dict[str, Any]],
        budgets: list[dict[str, Any]],
        savings_goals: list[dict[str, Any]],
        savings_contributions: list[dict[str, Any]],
        loans: list[dict[str, Any]],
        loan_repayments: list[dict[str, Any]],
        *,
        months: int = 6,
        min_months: int = 3,
        currency: str = "रू",
        end_month: str | None = None,
    ) -> HealthResult:
        window = completed_month_window(months, end_month=end_month)
        income = completed_month_totals(
            transactions, tx_type="income", months=months, end_month=end_month
        )
        expense = completed_month_totals(
            transactions, tx_type="expense", months=months, end_month=end_month
        )
        total_income = float(income.sum())
        total_expense = float(expense.sum())
        active_months = int(
            sum(1 for month in window if income.get(month, 0.0) > 0 or expense.get(month, 0.0) > 0)
        )

        components: list[HealthComponent] = []
        omitted: list[str] = []
        warnings: list[str] = []

        savings_rate = (total_income - total_expense) / total_income if total_income > 0 else None
        if savings_rate is None:
            omitted.append(COMPONENT_LABELS["savings_rate"])
        else:
            score = clamp(savings_rate / 0.20, 0.0, 1.0) * 100
            components.append(
                HealthComponent(
                    key="savings_rate",
                    label=COMPONENT_LABELS["savings_rate"],
                    score=round(score, 1),
                    weight=COMPONENT_WEIGHTS["savings_rate"],
                    weight_used=0.0,
                    value=round(savings_rate, 4),
                    status=_status(score),
                    explanation=(
                        f"You kept {savings_rate * 100:.1f}% of income over the last "
                        f"{len(window)} complete months; 20% is the target."
                    ),
                )
            )

        adherence = self._budget_adherence(
            transactions,
            budgets,
            window=window,
            currency=currency,
        )
        if adherence is None:
            omitted.append(COMPONENT_LABELS["budget_adherence"])
        else:
            score, value, explanation = adherence
            components.append(
                HealthComponent(
                    key="budget_adherence",
                    label=COMPONENT_LABELS["budget_adherence"],
                    score=round(score, 1),
                    weight=COMPONENT_WEIGHTS["budget_adherence"],
                    weight_used=0.0,
                    value=round(value, 4),
                    status=_status(score),
                    explanation=explanation,
                )
            )

        mean_expense = float(expense.mean()) if len(expense) else 0.0
        if mean_expense > 0:
            cv = float(np.std(expense.to_numpy(dtype=float)) / mean_expense)
            score = clamp(1.0 - cv / 0.50, 0.0, 1.0) * 100
            components.append(
                HealthComponent(
                    key="expense_stability",
                    label=COMPONENT_LABELS["expense_stability"],
                    score=round(score, 1),
                    weight=COMPONENT_WEIGHTS["expense_stability"],
                    weight_used=0.0,
                    value=round(cv, 4),
                    status=_status(score),
                    explanation=(
                        f"Monthly spending varies by {cv * 100:.1f}% around its average; "
                        "steadier spending scores higher."
                    ),
                )
            )
        else:
            omitted.append(COMPONENT_LABELS["expense_stability"])

        debt = self._debt_service(
            loans,
            loan_repayments,
            total_income=total_income,
            window=window,
            currency=currency,
        )
        if debt is None:
            omitted.append(COMPONENT_LABELS["debt_service"])
        else:
            score, value, explanation = debt
            components.append(
                HealthComponent(
                    key="debt_service",
                    label=COMPONENT_LABELS["debt_service"],
                    score=round(score, 1),
                    weight=COMPONENT_WEIGHTS["debt_service"],
                    weight_used=0.0,
                    value=round(value, 4),
                    status=_status(score),
                    explanation=explanation,
                )
            )

        if mean_expense > 0 and (savings_goals or savings_contributions):
            total_saved = float(
                sum(float(item.get("amount") or 0.0) for item in savings_contributions)
            )
            buffer_months = total_saved / mean_expense
            score = clamp(buffer_months / 3.0, 0.0, 1.0) * 100
            components.append(
                HealthComponent(
                    key="savings_buffer",
                    label=COMPONENT_LABELS["savings_buffer"],
                    score=round(score, 1),
                    weight=COMPONENT_WEIGHTS["savings_buffer"],
                    weight_used=0.0,
                    value=round(buffer_months, 2),
                    status=_status(score),
                    explanation=(
                        f"Saved contributions cover {buffer_months:.1f} month(s) of "
                        f"average expenses ({currency}{mean_expense:,.0f}/month); "
                        "3 months is the target."
                    ),
                )
            )
        else:
            omitted.append(COMPONENT_LABELS["savings_buffer"])

        recent_months = window[-3:]
        if recent_months and total_income > 0 and (savings_goals or savings_contributions):
            recent_income = float(income.loc[recent_months].sum())
            recent_saved = float(
                sum(
                    float(item.get("amount") or 0.0)
                    for item in savings_contributions
                    if str(item.get("date") or "")[:7] in recent_months
                )
            )
            if recent_income > 0:
                momentum = recent_saved / recent_income
                score = clamp(momentum / 0.10, 0.0, 1.0) * 100
                components.append(
                    HealthComponent(
                        key="savings_momentum",
                        label=COMPONENT_LABELS["savings_momentum"],
                        score=round(score, 1),
                        weight=COMPONENT_WEIGHTS["savings_momentum"],
                        weight_used=0.0,
                        value=round(momentum, 4),
                        status=_status(score),
                        explanation=(
                            f"You saved {momentum * 100:.1f}% of income in the last "
                            "3 months; 10% is the target."
                        ),
                    )
                )
            else:
                omitted.append(COMPONENT_LABELS["savings_momentum"])
        else:
            omitted.append(COMPONENT_LABELS["savings_momentum"])

        insufficient = active_months < min_months
        if insufficient:
            warnings.append(
                f"Only {active_months} complete month(s) of transactions are available; "
                "the score may be less reliable."
            )
        if omitted:
            warnings.append("Not enough data for: " + ", ".join(omitted) + ".")
        if not components:
            return HealthResult(
                score=0.0,
                grade="F",
                status="No data",
                period_months=len(window),
                components=[],
                currency=currency,
                insufficient_data=True,
                warnings=warnings + ["No transactions are available to calculate a health score."],
            )

        total_weight = sum(component.weight for component in components)
        weighted = 0.0
        for component in components:
            component.weight_used = round(component.weight / total_weight, 4)
            weighted += component.score * component.weight

        final_score = round(weighted / total_weight, 1)
        return HealthResult(
            score=final_score,
            grade=_grade(final_score),
            status=_overall_status(final_score),
            period_months=len(window),
            components=components,
            currency=currency,
            insufficient_data=insufficient,
            warnings=warnings,
        )

    @staticmethod
    def _budget_adherence(
        transactions: list[dict[str, Any]],
        budgets: list[dict[str, Any]],
        *,
        window: list[str],
        currency: str,
    ) -> tuple[float, float, str] | None:
        eligible = [row for row in budgets if row.get("month") and str(row["month"])[:7] in window]
        if not eligible:
            return None

        latest = max(str(row["month"])[:7] for row in eligible)
        rows = [row for row in eligible if str(row["month"])[:7] == latest]
        category_budgets = [row for row in rows if row.get("category_id")]
        overall_budgets = [row for row in rows if not row.get("category_id")]

        actual_by_category: dict[str, float] = {}
        month_expense = 0.0
        for transaction in transactions:
            if transaction.get("type") != "expense":
                continue
            if str(transaction.get("date") or "")[:7] != latest:
                continue
            amount = float(transaction.get("amount") or 0.0)
            month_expense += amount
            category_id = transaction.get("category_id")
            if category_id:
                key = str(category_id)
                actual_by_category[key] = actual_by_category.get(key, 0.0) + amount

        if category_budgets:
            met = 0
            for row in category_budgets:
                actual = actual_by_category.get(str(row["category_id"]), 0.0)
                if actual <= float(row.get("amount") or 0.0):
                    met += 1
            ratio = met / len(category_budgets)
            return (
                ratio * 100,
                ratio,
                f"{met} of {len(category_budgets)} category budgets were met in {latest}.",
            )

        if overall_budgets:
            amount = float(overall_budgets[0].get("amount") or 0.0)
            if amount <= 0:
                return None
            ratio = clamp(amount / month_expense, 0.0, 1.0) if month_expense > 0 else 1.0
            return (
                ratio * 100,
                ratio,
                f"You spent {currency}{month_expense:,.0f} against an overall budget "
                f"of {currency}{amount:,.0f} in {latest}.",
            )

        return None

    @staticmethod
    def _debt_service(
        loans: list[dict[str, Any]],
        loan_repayments: list[dict[str, Any]],
        *,
        total_income: float,
        window: list[str],
        currency: str,
    ) -> tuple[float, float, str] | None:
        borrow_ids = {str(loan["id"]) for loan in loans if loan.get("direction") == "borrow"}
        if not borrow_ids or total_income <= 0:
            return None

        repaid = sum(
            float(item.get("amount") or 0.0)
            for item in loan_repayments
            if str(item.get("loan_id")) in borrow_ids and str(item.get("date") or "")[:7] in window
        )
        ratio = repaid / total_income
        score = clamp(1.0 - ratio / 0.30, 0.0, 1.0) * 100
        return (
            score,
            ratio,
            f"Loan repayments used {ratio * 100:.1f}% of income over the period "
            f"({currency}{repaid:,.0f}); 30% is the caution line.",
        )
