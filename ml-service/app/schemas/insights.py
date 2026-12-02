"""Schemas for the Stage 7 insight features."""

from __future__ import annotations

from pydantic import BaseModel, Field

from .common import Meta


class PatternCategory(BaseModel):
    category_id: str
    category_name: str
    share: float


class SpendingPattern(BaseModel):
    id: int
    label: str
    description: str
    months_count: int
    average_monthly_spend: float
    top_categories: list[PatternCategory] = Field(default_factory=list)


class MonthAssignment(BaseModel):
    month: str
    pattern_id: int | None
    total_expense: float


class SpendingPatternsData(BaseModel):
    current_month: str | None
    current_pattern_id: int | None
    current_pattern_label: str | None
    current_total_expense: float
    patterns: list[SpendingPattern] = Field(default_factory=list)
    assignments: list[MonthAssignment] = Field(default_factory=list)
    months_used: int
    silhouette: float | None
    currency: str


class SpendingPatternsResponse(BaseModel):
    data: SpendingPatternsData
    meta: Meta


class HealthComponent(BaseModel):
    key: str
    label: str
    score: float
    weight: float
    weight_used: float
    value: float
    status: str
    explanation: str


class HealthScoreData(BaseModel):
    score: float
    grade: str
    status: str
    period_months: int
    components: list[HealthComponent] = Field(default_factory=list)
    currency: str


class HealthScoreResponse(BaseModel):
    data: HealthScoreData
    meta: Meta


class GoalPrediction(BaseModel):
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


class SavingsGoalsData(BaseModel):
    goals: list[GoalPrediction] = Field(default_factory=list)
    active_goals: int
    total_target: float
    total_saved: float
    total_remaining: float
    monthly_capacity: float
    total_required_monthly: float
    currency: str


class SavingsGoalsResponse(BaseModel):
    data: SavingsGoalsData
    meta: Meta


class InsightsSummaryData(BaseModel):
    health: HealthScoreData
    spending_patterns: SpendingPatternsData
    savings_goals: SavingsGoalsData


class InsightsSummaryResponse(BaseModel):
    data: InsightsSummaryData
    meta: Meta
