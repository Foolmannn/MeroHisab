"""Anomaly detection schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field

from .common import Meta


class AnomalyItem(BaseModel):
    transaction_id: str
    date: str
    amount: float
    category_id: str | None
    category_name: str | None
    score: float
    severity: str
    reason: str


class AnomalyData(BaseModel):
    anomalies: list[AnomalyItem] = Field(default_factory=list)
    checked: int
    lookback_days: int


class AnomalyResponse(BaseModel):
    data: AnomalyData
    meta: Meta
