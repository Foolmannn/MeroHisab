"""Shared date and numeric helpers."""

from __future__ import annotations

import calendar
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal


def parse_date(value: str | date | datetime) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def parse_month(value: str) -> str:
    """Return a canonical ``YYYY-MM`` string."""
    if not value:
        raise ValueError("month is required")
    parsed = datetime.strptime(value[:7], "%Y-%m")
    return parsed.strftime("%Y-%m")


def month_start(month: str) -> date:
    return date.fromisoformat(f"{parse_month(month)}-01")


def add_months(month: str, delta: int) -> str:
    start = month_start(month)
    year = start.year + (start.month - 1 + delta) // 12
    month_number = (start.month - 1 + delta) % 12 + 1
    return f"{year:04d}-{month_number:02d}"


def next_month(month: str) -> str:
    return add_months(month, 1)


def current_month() -> str:
    today = date.today()
    return f"{today.year:04d}-{today.month:02d}"


def month_range(start: str, end_exclusive: str) -> list[str]:
    """Inclusive start, exclusive end. Both values are ``YYYY-MM``."""
    start = parse_month(start)
    end_exclusive = parse_month(end_exclusive)
    if start >= end_exclusive:
        return []
    months: list[str] = []
    cursor = start
    while cursor < end_exclusive:
        months.append(cursor)
        cursor = next_month(cursor)
    return months


def month_of(value: str | date | datetime) -> str:
    """Return the canonical ``YYYY-MM`` month for a date-like value."""
    if isinstance(value, (date, datetime)):
        return f"{value.year:04d}-{value.month:02d}"
    return str(value)[:7]


def add_months_to_date(value: date, delta: int) -> date:
    """Shift a date by whole months, clamping the day to the target month."""
    month_index = value.month - 1 + delta
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    day = min(value.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def round_amount(value: float, *, step: int = 100) -> float:
    if value <= 0:
        return 0.0
    rounded = Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    nearest = int(rounded / step) * step
    if nearest == 0:
        nearest = step
    return float(nearest)


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))
