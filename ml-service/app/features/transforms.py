"""Feature engineering shared by the model implementations."""

from __future__ import annotations

import re
from typing import Any

import pandas as pd

from ..utils import add_months, current_month, month_range, next_month, parse_month

_WHITESPACE = re.compile(r"\s+")


def normalize_text(*parts: str | None) -> str:
    text = " ".join(part for part in parts if part)
    return _WHITESPACE.sub(" ", text.strip().lower())


def transactions_frame(transactions: list[dict[str, Any]]) -> pd.DataFrame:
    columns = [
        "id",
        "type",
        "amount",
        "category_id",
        "category_name",
        "date",
        "note",
        "source",
    ]
    if not transactions:
        return pd.DataFrame(columns=columns)

    frame = pd.DataFrame(transactions)
    frame["amount"] = pd.to_numeric(frame["amount"], errors="coerce").fillna(0.0)
    frame["date"] = pd.to_datetime(frame["date"], errors="coerce")
    frame = frame.dropna(subset=["date"])
    frame["month"] = frame["date"].dt.strftime("%Y-%m")
    frame["day_of_week"] = frame["date"].dt.dayofweek
    for column, default in (
        ("category_id", None),
        ("category_name", None),
        ("note", ""),
        ("source", ""),
    ):
        if column not in frame.columns:
            frame[column] = default
        elif default is not None:
            frame[column] = frame[column].fillna(default)
    return frame


def monthly_series(
    transactions: list[dict[str, Any]],
    *,
    tx_type: str = "expense",
    category_id: str | None = None,
) -> pd.Series:
    frame = transactions_frame(transactions)
    if frame.empty:
        return pd.Series(dtype=float)

    frame = frame[frame["type"] == tx_type]
    if category_id:
        frame = frame[frame["category_id"] == category_id]
    if frame.empty:
        return pd.Series(dtype=float)

    grouped = frame.groupby("month")["amount"].sum().sort_index()
    start = str(grouped.index.min())
    end = next_month(str(grouped.index.max()))
    return grouped.reindex(month_range(start, end), fill_value=0.0).astype(float)


def completed_month_window(months: int, *, end_month: str | None = None) -> list[str]:
    """Return the last ``months`` complete months.

    ``end_month`` is exclusive and defaults to the current month, so the most
    recent entry is always a month that has already finished.
    """
    end = parse_month(end_month) if end_month else current_month()
    start = add_months(end, -max(1, int(months)))
    return month_range(start, end)


def completed_month_totals(
    transactions: list[dict[str, Any]],
    *,
    tx_type: str,
    months: int,
    end_month: str | None = None,
) -> pd.Series:
    """Monthly totals for the last ``months`` complete months (zeros included)."""
    window = completed_month_window(months, end_month=end_month)
    frame = transactions_frame(transactions)
    if frame.empty:
        return pd.Series(0.0, index=window, dtype=float)

    frame = frame[(frame["type"] == tx_type) & frame["month"].isin(window)]
    if frame.empty:
        return pd.Series(0.0, index=window, dtype=float)

    grouped = frame.groupby("month")["amount"].sum()
    return grouped.reindex(window, fill_value=0.0).astype(float)


def expense_category_window(
    transactions: list[dict[str, Any]],
    *,
    months: int,
    end_month: str | None = None,
) -> pd.DataFrame:
    """Expense totals by category for the last ``months`` complete months."""
    window = completed_month_window(months, end_month=end_month)
    frame = transactions_frame(transactions)
    if frame.empty:
        return pd.DataFrame(index=window, dtype=float)

    frame = frame[(frame["type"] == "expense") & frame["month"].isin(window)].copy()
    if frame.empty:
        return pd.DataFrame(index=window, dtype=float)

    frame["category_id"] = frame["category_id"].fillna("__uncategorised__").astype(str)
    pivot = frame.pivot_table(
        index="month",
        columns="category_id",
        values="amount",
        aggfunc="sum",
        fill_value=0.0,
    )
    return pivot.reindex(window, fill_value=0.0).fillna(0.0)


def category_monthly_pivot(transactions: list[dict[str, Any]]) -> pd.DataFrame:
    frame = transactions_frame(transactions)
    if frame.empty:
        return pd.DataFrame()
    expenses = frame[frame["type"] == "expense"]
    if expenses.empty:
        return pd.DataFrame()
    pivot = expenses.pivot_table(
        index="month",
        columns="category_id",
        values="amount",
        aggfunc="sum",
        fill_value=0.0,
    ).sort_index()
    start = str(pivot.index.min())
    end = next_month(str(pivot.index.max()))
    return pivot.reindex(month_range(start, end), fill_value=0.0)


def category_name_map(categories: list[dict[str, Any]]) -> dict[str, str]:
    return {category["id"]: category["name"] for category in categories}


def income_monthly_average(transactions: list[dict[str, Any]], months: int = 3) -> float:
    series = monthly_series(transactions, tx_type="income")
    if series.empty:
        return 0.0
    return float(series.tail(months).mean())
