"""Categorisation schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .common import Meta


class CategorizeRequest(BaseModel):
    note: str = Field(min_length=1, max_length=500)
    source: str = Field(default="", max_length=200)
    type: Literal["expense", "income"] = "expense"
    amount: float | None = Field(default=None, gt=0)


class CategoryAlternative(BaseModel):
    category_id: str
    category_name: str
    confidence: float


class CategorizeData(BaseModel):
    category_id: str | None
    category_name: str | None
    confidence: float
    method: str
    alternatives: list[CategoryAlternative] = Field(default_factory=list)


class CategorizeResponse(BaseModel):
    data: CategorizeData
    meta: Meta


class TrainData(BaseModel):
    trained: bool
    samples: int
    classes: list[str]
    seeded_samples: int = 0
    train_accuracy: float | None = None
    cv_accuracy: float | None = None


class TrainResponse(BaseModel):
    data: TrainData
    meta: Meta
