"""Savings goal completion projections.

The projection uses the average of the last three months of contributions.
When a goal has no recent contributions, available monthly cash flow
(income minus expenses) is used instead and the result is marked low confidence.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from ..features.transforms import completed_month_totals, completed_month_window
from ..utils import (
    add_months,
    add_months_to_date,
    clamp,
    month_of,
    month_range,
    next_month,
    parse_date,
)


@dataclass
class GoalPrediction:
    goal_id: str
    name: str
    target_amount: float
    saved_amount: float
    remaining_amount: float
    percent_complete: float
    monthly_rate: float
    rate_source: str
    projected_date: str | None
    projected_months: int | None
    target_date: str | None
    required_monthly: float | None
    status: str
    on_track: bool
    confidence: str
    rationale: str


@dataclass
class SavingsResult:
    goals: list[GoalPrediction] = field(default_factory=list)
    active_goals: int = 0
    total_target: float = 0.0
    total_saved: float = 0.0
    total_remaining: float = 0.0
    monthly_capacity: float = 0.0
    total_required_monthly: float = 0.0
    currency: str = "रू"
    insufficient_data: bool = False
    warnings: list[str] = field(default_factory=list)


def _trailing_months(as_of: date, count: int) -> list[str]:
    end = month_of(as_of)
    start = add_months(end, -(max(1, count) - 1))
    return month_range(start, next_month(end))


class SavingsGoalPredictor:
    version = "savings-goals-v1"

    def predict(
        self,
        goals: list[dict[str, Any]],
        contributions: list[dict[str, Any]],
        transactions: list[dict[str, Any]],
        *,
        as_of: date | None = None,
        lookback_months: int = 3,
        currency: str = "रू",
    ) -> SavingsResult:
        today = as_of or date.today()
        trailing = _trailing_months(today, lookback_months)

        # Use a slightly longer window for cash flow so a single unusual month
        # does not erase the fallback projection, but average over months that
        # actually contain data so new users are not under-counted.
        capacity_months = max(lookback_months, 6)
        capacity_end = month_of(today)
        income = completed_month_totals(
            transactions, tx_type="income", months=capacity_months, end_month=capacity_end
        )
        expense = completed_month_totals(
            transactions, tx_type="expense", months=capacity_months, end_month=capacity_end
        )
        capacity_window = completed_month_window(capacity_months, end_month=capacity_end)
        active_capacity_months = max(
            1,
            sum(
                1
                for month in capacity_window
                if income.get(month, 0.0) > 0 or expense.get(month, 0.0) > 0
            ),
        )
        monthly_capacity = float(income.sum() - expense.sum()) / active_capacity_months
        monthly_capacity = max(0.0, monthly_capacity)

        if not goals:
            return SavingsResult(
                monthly_capacity=round(monthly_capacity, 2),
                currency=currency,
                insufficient_data=True,
                warnings=["No savings goals are defined."],
            )

        contributions_by_goal: dict[str, list[dict[str, Any]]] = {}
        for item in contributions:
            contributions_by_goal.setdefault(str(item.get("goal_id")), []).append(item)

        predictions: list[GoalPrediction] = []
        warnings: list[str] = []
        for goal in goals:
            if str(goal.get("status") or "active") == "cancelled":
                continue
            goal_id = str(goal["id"])
            goal_contributions = contributions_by_goal.get(goal_id, [])
            prediction = self._predict_goal(
                goal,
                goal_contributions,
                today=today,
                trailing=trailing,
                monthly_capacity=monthly_capacity,
                lookback_months=lookback_months,
                currency=currency,
            )
            predictions.append(prediction)
            if prediction.status == "overdue":
                warnings.append(f"{prediction.name} is past its target date.")
            if prediction.status == "at_risk":
                warnings.append(f"{prediction.name} is projected to miss its target date.")

        active = [
            item for item in predictions if item.status != "completed" and item.remaining_amount > 0
        ]
        total_required = sum(
            item.required_monthly for item in active if item.required_monthly is not None
        )
        insufficient = not active and not any(item.status == "completed" for item in predictions)
        if active and monthly_capacity <= 0 and all(item.rate_source == "none" for item in active):
            warnings.append(
                "No recent contributions or positive cash flow are available to "
                "project goal completion."
            )

        return SavingsResult(
            goals=predictions,
            active_goals=len(active),
            total_target=round(sum(item.target_amount for item in active), 2),
            total_saved=round(sum(item.saved_amount for item in active), 2),
            total_remaining=round(sum(item.remaining_amount for item in active), 2),
            monthly_capacity=round(monthly_capacity, 2),
            total_required_monthly=round(total_required, 2),
            currency=currency,
            insufficient_data=insufficient,
            warnings=warnings,
        )

    @staticmethod
    def _predict_goal(
        goal: dict[str, Any],
        goal_contributions: list[dict[str, Any]],
        *,
        today: date,
        trailing: list[str],
        monthly_capacity: float,
        lookback_months: int,
        currency: str,
    ) -> GoalPrediction:
        goal_id = str(goal["id"])
        name = str(goal.get("name") or "Savings goal")
        target = float(goal.get("target_amount") or 0.0)
        saved = float(sum(float(item.get("amount") or 0.0) for item in goal_contributions))
        remaining = round(max(target - saved, 0.0), 2)
        percent_complete = round(clamp(saved / target, 0.0, 1.0) * 100, 1) if target > 0 else 0.0

        target_date_raw = goal.get("target_date")
        target_date = parse_date(str(target_date_raw)) if target_date_raw else None

        recent_total = sum(
            float(item.get("amount") or 0.0)
            for item in goal_contributions
            if str(item.get("date") or "")[:7] in trailing
        )
        monthly_rate = recent_total / max(1, lookback_months)
        contribution_months = len(
            {
                str(item.get("date") or "")[:7]
                for item in goal_contributions
                if str(item.get("date") or "")[:7] in trailing
                and float(item.get("amount") or 0.0) > 0
            }
        )

        if remaining <= 0 or str(goal.get("status") or "active") == "completed":
            return GoalPrediction(
                goal_id=goal_id,
                name=name,
                target_amount=round(target, 2),
                saved_amount=round(saved, 2),
                remaining_amount=0.0,
                percent_complete=100.0,
                monthly_rate=round(monthly_rate, 2),
                rate_source="contributions" if monthly_rate > 0 else "none",
                projected_date=None,
                projected_months=0,
                target_date=target_date.isoformat() if target_date else None,
                required_monthly=None,
                status="completed",
                on_track=True,
                confidence="high",
                rationale=(
                    f"Goal reached: {currency}{saved:,.0f} saved against a target "
                    f"of {currency}{target:,.0f}."
                ),
            )

        if monthly_rate > 0:
            rate_source = "contributions"
            effective_rate = monthly_rate
        elif monthly_capacity > 0:
            rate_source = "capacity"
            effective_rate = monthly_capacity
        else:
            rate_source = "none"
            effective_rate = 0.0

        projected_months: int | None = None
        projected_date: date | None = None
        if effective_rate > 0:
            projected_months = max(1, math.ceil(remaining / effective_rate))
            projected_date = add_months_to_date(today, projected_months)

        required_monthly: float | None = None
        if target_date is not None and target_date > today:
            days = (target_date - today).days
            months_left = max(1, math.ceil(days / 30.44))
            required_monthly = round(remaining / months_left, 2)

        if target_date is not None and target_date < today:
            status = "overdue"
        elif projected_date is None:
            status = "stalled"
        elif target_date is not None and projected_date > target_date:
            status = "at_risk"
        else:
            status = "on_track"

        on_track = status == "on_track"
        if contribution_months >= lookback_months:
            confidence = "high"
        elif contribution_months >= 1:
            confidence = "medium"
        else:
            confidence = "low"

        if rate_source == "contributions":
            rationale = (
                f"Based on {currency}{monthly_rate:,.0f}/month saved over the last "
                f"{lookback_months} month(s), the remaining {currency}{remaining:,.0f} "
                f"takes {projected_months} month(s)."
            )
        elif rate_source == "capacity":
            rationale = (
                "No recent contributions; using available monthly cash flow of "
                f"{currency}{monthly_capacity:,.0f} to estimate "
                f"{projected_months} month(s)."
            )
        else:
            rationale = (
                "No recent contributions or positive cash flow, so a completion "
                "date cannot be projected."
            )

        if target_date is not None and required_monthly is not None:
            rationale += (
                f" Target date {target_date.isoformat()} needs about "
                f"{currency}{required_monthly:,.0f}/month."
            )

        return GoalPrediction(
            goal_id=goal_id,
            name=name,
            target_amount=round(target, 2),
            saved_amount=round(saved, 2),
            remaining_amount=remaining,
            percent_complete=percent_complete,
            monthly_rate=round(monthly_rate, 2),
            rate_source=rate_source,
            projected_date=projected_date.isoformat() if projected_date else None,
            projected_months=projected_months,
            target_date=target_date.isoformat() if target_date else None,
            required_monthly=required_monthly,
            status=status,
            on_track=on_track,
            confidence=confidence,
            rationale=rationale,
        )
