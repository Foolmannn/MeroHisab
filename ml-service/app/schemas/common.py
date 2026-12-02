"""Shared response envelope and error schemas."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

DataSource = Literal["synthetic", "live"]
MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"


def utcnow() -> datetime:
    return datetime.now(UTC)


class Meta(BaseModel):
    source: DataSource
    model_version: str | None = None
    trained_at: datetime = Field(default_factory=utcnow)
    sample_size: int = 0
    insufficient_data: bool = False
    warnings: list[str] = Field(default_factory=list)


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Any | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
