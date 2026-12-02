"""Budget recommendation schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field

from .common import Meta


class BudgetRecommendation(BaseModel):
    category_id: str
    category_name: str
    current_amount: float
    current_budget_exists: bool
    recommended_amount: float
    delta: float
    confidence: str
    rationale: str


class BudgetData(BaseModel):
    month: str
    recommendations: list[BudgetRecommendation] = Field(default_factory=list)
    total_recommended: float
    total_income: float
    capped: bool
    currency: str


class BudgetResponse(BaseModel):
    data: BudgetData
    meta: Meta
