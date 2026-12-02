"""Synthetic bootstrap schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .common import MONTH_PATTERN, Meta


class SyntheticRequest(BaseModel):
    months: int = Field(default=18, ge=1, le=120)
    seed: int = Field(default=42, ge=0, le=2**32 - 1)
    end_month: str | None = Field(default=None, pattern=MONTH_PATTERN)


class SyntheticTransaction(BaseModel):
    id: str
    type: Literal["income", "expense"]
    amount: float
    category_id: str | None
    category_name: str | None
    date: str
    note: str
    source: str


class SyntheticCategory(BaseModel):
    id: str
    name: str
    kind: Literal["income", "expense"]
    color: str | None = None
    is_default: bool = False


class SyntheticBudget(BaseModel):
    id: str
    month: str
    category_id: str | None
    category_name: str | None
    amount: float


class SyntheticData(BaseModel):
    transactions: list[SyntheticTransaction]
    categories: list[SyntheticCategory]
    budgets: list[SyntheticBudget]
    known_anomaly_ids: list[str]
    end_month: str


class SyntheticResponse(BaseModel):
    data: SyntheticData
    meta: Meta
