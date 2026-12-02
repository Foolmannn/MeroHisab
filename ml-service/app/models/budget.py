"""Budget recommendations from historical monthly spend."""

from __future__ import annotations

from dataclasses import dataclass, field
from statistics import median as median_value
from typing import Any

from ..features.transforms import (
    category_monthly_pivot,
    category_name_map,
    income_monthly_average,
)
from ..utils import clamp, round_amount


@dataclass
class BudgetRecommendation:
    category_id: str
    category_name: str
    current_amount: float
    current_budget_exists: bool
    recommended_amount: float
    delta: float
    confidence: str
    rationale: str


@dataclass
class BudgetResult:
    month: str
    recommendations: list[BudgetRecommendation] = field(default_factory=list)
    total_recommended: float = 0.0
    total_income: float = 0.0
    capped: bool = False
    insufficient_data: bool = False
    warnings: list[str] = field(default_factory=list)


class BudgetRecommender:
    version = "budget-v1"

    def recommend(
        self,
        transactions: list[dict[str, Any]],
        categories: list[dict[str, Any]],
        budgets: list[dict[str, Any]],
        *,
        target_month: str,
        income_months: int = 3,
        min_months: int = 2,
        currency: str = "रू",
    ) -> BudgetResult:
        names = category_name_map(categories)
        pivot = category_monthly_pivot(transactions)
        if pivot.empty:
            return BudgetResult(
                month=target_month,
                insufficient_data=True,
                warnings=["No expense history is available to recommend budgets."],
            )

        history = pivot[pivot.index < target_month]
        if history.empty:
            return BudgetResult(
                month=target_month,
                insufficient_data=True,
                warnings=["No completed months are available before the target month."],
            )

        if len(history) < min_months:
            warning = (
                f"Only {len(history)} complete month(s) of expenses are available; "
                "recommendations use the data that exists."
            )
        else:
            warning = None

        current_by_category: dict[str, float] = {}
        for row in budgets:
            if row.get("month") != target_month or row.get("category_id") is None:
                continue
            current_by_category[str(row["category_id"])] = float(row.get("amount") or 0.0)

        recommendations: list[BudgetRecommendation] = []
        for category_id in history.columns:
            series = history[category_id].tail(3)
            if float(series.sum()) <= 0:
                continue
            key = str(category_id)
            values = series.to_numpy(dtype=float)
            nonzero = values[values > 0]
            base = float(median_value(nonzero)) if len(nonzero) else 0.0

            # Treat a single month more than 3× the previous median as a
            # one-off purchase rather than a new spending level.
            if len(values) > 1:
                previous_median = float(median_value(values[:-1]))
                if values[-1] > 3 * max(previous_median, 1.0):
                    trend = 0.0
                else:
                    trend = clamp(
                        (values[-1] - previous_median) / max(previous_median, 1.0),
                        -0.25,
                        0.25,
                    )
            else:
                trend = 0.0

            adjusted = max(0.0, base * (1.0 + 0.2 * trend))
            recommended = round_amount(adjusted, step=100 if adjusted >= 1000 else 10)

            nonzero_months = int((values > 0).sum())
            if nonzero_months >= 3:
                confidence = "high"
            elif nonzero_months >= 2:
                confidence = "medium"
            else:
                confidence = "low"

            trend_note = "rising" if trend > 0.05 else "falling" if trend < -0.05 else "steady"
            rationale = (
                f"Based on the median of the last {len(values)} month(s) of "
                f"{names.get(key, 'this category')} spending ({currency}{base:,.0f}); "
                f"trend is {trend_note}."
            )
            current = current_by_category.get(key)
            recommendations.append(
                BudgetRecommendation(
                    category_id=key,
                    category_name=names.get(key, "Unknown"),
                    current_amount=round(float(current), 2) if current is not None else 0.0,
                    current_budget_exists=current is not None,
                    recommended_amount=recommended,
                    delta=round(recommended - float(current or 0.0), 2),
                    confidence=confidence,
                    rationale=rationale,
                )
            )

        recommendations.sort(key=lambda item: item.recommended_amount, reverse=True)
        total_recommended = round(sum(item.recommended_amount for item in recommendations), 2)
        total_income = round(income_monthly_average(transactions, months=income_months), 2)
        capped = False
        warnings_out = [warning] if warning else []

        if total_income > 0 and total_recommended > total_income * 0.9:
            scale = (total_income * 0.9) / total_recommended
            for item in recommendations:
                item.recommended_amount = round_amount(item.recommended_amount * scale, step=100)
                item.delta = round(item.recommended_amount - item.current_amount, 2)
                item.rationale += " Scaled to keep total budgets within 90% of average income."
            total_recommended = round(sum(item.recommended_amount for item in recommendations), 2)
            capped = True
            warnings_out.append(
                "Recommended total exceeded 90% of average monthly income and was scaled down."
            )

        return BudgetResult(
            month=target_month,
            recommendations=recommendations,
            total_recommended=total_recommended,
            total_income=total_income,
            capped=capped,
            insufficient_data=len(history) < min_months,
            warnings=warnings_out,
        )
