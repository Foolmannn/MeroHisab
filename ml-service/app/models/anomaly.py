"""Unusual-spending detection using Isolation Forest plus robust baselines."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from ..features.transforms import transactions_frame


@dataclass
class AnomalyItem:
    transaction_id: str
    date: str
    amount: float
    category_id: str | None
    category_name: str | None
    score: float
    severity: str
    reason: str


@dataclass
class AnomalyResult:
    items: list[AnomalyItem] = field(default_factory=list)
    checked: int = 0
    insufficient_data: bool = False
    warnings: list[str] = field(default_factory=list)


def _robust_stats(values: np.ndarray) -> tuple[float, float]:
    if len(values) == 0:
        return 0.0, 1.0
    median = float(np.median(values))
    mad = float(np.median(np.abs(values - median)))
    if mad <= 0:
        mad = float(np.std(values)) if np.std(values) > 0 else 1.0
    return median, mad


class AnomalyDetector:
    version = "anomaly-v1"

    def detect(
        self,
        transactions: list[dict],
        *,
        lookback_days: int = 90,
        min_samples: int = 30,
        currency: str = "रू",
        today: date | None = None,
        limit: int = 50,
    ) -> AnomalyResult:
        frame = transactions_frame(transactions)
        if frame.empty:
            return AnomalyResult(
                insufficient_data=True,
                warnings=["No transactions are available for anomaly detection."],
            )

        frame = frame[frame["type"] == "expense"].copy()
        if frame.empty:
            return AnomalyResult(
                insufficient_data=True,
                warnings=["No expense transactions are available."],
            )

        global_median, global_mad = _robust_stats(frame["amount"].to_numpy(dtype=float))
        category_stats: dict[str, tuple[float, float]] = {}
        for category_id, group in frame.groupby("category_id", dropna=False):
            key = str(category_id) if pd.notna(category_id) else "__none__"
            if len(group) >= 3:
                category_stats[key] = _robust_stats(group["amount"].to_numpy(dtype=float))

        frame = frame.sort_values(["category_id", "date"]).reset_index(drop=True)
        previous_gap: list[float] = []
        last_seen: dict[str, pd.Timestamp] = {}
        for _, row in frame.iterrows():
            key = str(row["category_id"]) if pd.notna(row["category_id"]) else "__none__"
            seen = last_seen.get(key)
            gap = (row["date"] - seen).days if seen is not None else 30.0
            previous_gap.append(float(max(gap, 0)))
            last_seen[key] = row["date"]

        medians = []
        mads = []
        for _, row in frame.iterrows():
            key = str(row["category_id"]) if pd.notna(row["category_id"]) else "__none__"
            median, mad = category_stats.get(key, (global_median, global_mad))
            medians.append(median)
            mads.append(mad)

        medians_array = np.asarray(medians, dtype=float)
        mads_array = np.asarray(mads, dtype=float)
        amounts = frame["amount"].to_numpy(dtype=float)
        ratios = amounts / np.maximum(medians_array, 1.0)
        robust_z = 0.6745 * (amounts - medians_array) / np.maximum(mads_array, 1e-9)

        features = np.column_stack(
            [
                np.log1p(amounts),
                ratios,
                frame["day_of_week"].to_numpy(dtype=float),
                np.asarray(previous_gap, dtype=float),
            ]
        )

        if_scores = np.zeros(len(frame), dtype=float)
        if_flags = np.zeros(len(frame), dtype=bool)
        insufficient = len(frame) < min_samples
        if not insufficient:
            model = IsolationForest(
                n_estimators=200,
                contamination="auto",
                random_state=42,
            )
            model.fit(features)
            if_scores = -model.decision_function(features)
            if_flags = model.predict(features) == -1

        cutoff = None
        if lookback_days > 0:
            reference = today or date.today()
            cutoff = reference - timedelta(days=lookback_days)

        flagged: list[AnomalyItem] = []
        for index, row in frame.iterrows():
            ratio = float(ratios[index])
            z_score = float(robust_z[index])
            # Require a meaningful absolute amount as well as a large ratio,
            # so small everyday purchases are not flagged on low-spend categories.
            is_robust_outlier = (ratio >= 3.0 and amounts[index] >= 500) or z_score >= 3.5
            if not (is_robust_outlier or if_flags[index]):
                continue
            if cutoff is not None and row["date"].date() < cutoff:
                continue

            severity = (
                "high"
                if ratio >= 5.0 or if_scores[index] >= np.quantile(if_scores, 0.99)
                else "medium"
            )
            category_name = row.get("category_name")
            median = float(medians[index])
            reason = (
                f"Amount is {ratio:.1f}× the usual {category_name or 'category'} "
                f"spend (typical {currency}{median:,.0f})."
            )
            flagged.append(
                AnomalyItem(
                    transaction_id=str(row["id"]),
                    date=row["date"].date().isoformat(),
                    amount=round(float(row["amount"]), 2),
                    category_id=str(row["category_id"]) if pd.notna(row["category_id"]) else None,
                    category_name=str(category_name) if category_name else None,
                    score=round(float(if_scores[index]), 4),
                    severity=severity,
                    reason=reason,
                )
            )

        flagged.sort(
            key=lambda item: (item.severity != "high", -item.score, item.date), reverse=False
        )
        flagged = flagged[:limit]

        warnings_out: list[str] = []
        if insufficient:
            warnings_out.append(
                f"Only {len(frame)} expense rows are available; "
                "using robust baselines instead of Isolation Forest."
            )

        checked = len(frame)
        if cutoff is not None:
            checked = int((frame["date"].dt.date >= cutoff).sum())
        return AnomalyResult(
            items=flagged,
            checked=checked,
            insufficient_data=insufficient,
            warnings=warnings_out,
        )
