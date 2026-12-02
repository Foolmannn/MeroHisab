"""Forecast schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field

from .common import Meta


class ForecastPoint(BaseModel):
    month: str
    amount: float
    lower: float
    upper: float


class HistoryPoint(BaseModel):
    month: str
    amount: float


class ForecastData(BaseModel):
    category_id: str | None = None
    category_name: str | None = None
    periods: int
    history: list[HistoryPoint] = Field(default_factory=list)
    forecast: list[ForecastPoint] = Field(default_factory=list)
    mae: float | None = None
    model: str


class ForecastResponse(BaseModel):
    data: ForecastData
    meta: Meta
