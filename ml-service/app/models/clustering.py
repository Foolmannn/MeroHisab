"""Spending behaviour clustering.

The service is single-user, so K-Means clusters the user's *months* by their
category-share vector. That produces readable spending modes (for example a
rent-heavy month versus a food-and-transport month) without ever mixing one
user's data with another's.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score

from ..features.transforms import category_name_map, expense_category_window


@dataclass
class PatternCategory:
    category_id: str
    category_name: str
    share: float


@dataclass
class SpendingPattern:
    id: int
    label: str
    description: str
    months_count: int
    average_monthly_spend: float
    top_categories: list[PatternCategory] = field(default_factory=list)


@dataclass
class MonthAssignment:
    month: str
    pattern_id: int | None
    total_expense: float


@dataclass
class ClusteringResult:
    current_month: str | None = None
    current_pattern_id: int | None = None
    current_pattern_label: str | None = None
    current_total_expense: float = 0.0
    patterns: list[SpendingPattern] = field(default_factory=list)
    assignments: list[MonthAssignment] = field(default_factory=list)
    months_used: int = 0
    silhouette: float | None = None
    insufficient_data: bool = False
    warnings: list[str] = field(default_factory=list)


def _pattern_label(
    names: dict[str, str],
    centroid: pd.Series,
    overall: pd.Series,
) -> tuple[str, str, list[PatternCategory]]:
    ordered = centroid.sort_values(ascending=False)
    top_categories = [
        PatternCategory(
            category_id=str(category_id),
            category_name=names.get(str(category_id), "Uncategorised"),
            share=round(float(share), 4),
        )
        for category_id, share in ordered.items()
        if float(share) > 0.02
    ][:3]

    over_indexed = [
        (str(category_id), names.get(str(category_id), "Uncategorised"))
        for category_id, share in ordered.items()
        if float(share) >= float(overall.get(category_id, 0.0)) + 0.02 and float(share) > 0.05
    ][:2]

    if not over_indexed:
        return (
            "Balanced",
            "Spending is spread fairly evenly across categories.",
            top_categories,
        )

    label = " & ".join(name for _, name in over_indexed)
    label = f"{label} heavy"
    description = (
        f"Higher share of {' and '.join(name for _, name in over_indexed)} "
        "spending than the overall average."
    )
    return label, description, top_categories


class SpendingClusterer:
    version = "spending-patterns-v1"

    def analyze(
        self,
        transactions: list[dict[str, Any]],
        categories: list[dict[str, Any]],
        *,
        months: int = 12,
        clusters: int | None = None,
        min_months: int = 6,
        max_clusters: int = 5,
        end_month: str | None = None,
    ) -> ClusteringResult:
        pivot = expense_category_window(
            transactions,
            months=months,
            end_month=end_month,
        )
        totals = pivot.sum(axis=1) if not pivot.empty else pd.Series(dtype=float)
        active = pivot.loc[totals > 0] if not pivot.empty else pivot

        if pivot.empty or pivot.shape[1] == 0 or active.empty:
            return ClusteringResult(
                insufficient_data=True,
                warnings=["No expense history is available to detect spending patterns."],
            )

        shares = pivot.div(totals.replace(0, np.nan), axis=0).fillna(0.0)
        shares = shares.loc[active.index]
        shares = shares.loc[:, shares.sum(axis=0) > 0]
        names = category_name_map(categories)
        months_used = len(shares)
        warnings: list[str] = []

        if months_used < min_months:
            warnings.append(
                f"Only {months_used} complete month(s) of expenses are available; "
                "showing the overall spending mix instead of K-Means patterns."
            )
            return self._fallback(
                shares,
                totals,
                names,
                months_used=months_used,
                warnings=warnings,
            )

        n_distinct = int(shares.drop_duplicates().shape[0])
        max_k = min(max_clusters, n_distinct, months_used - 1)
        if max_k < 2:
            warnings.append(
                "Spending is too uniform to separate into multiple patterns; "
                "showing the overall spending mix."
            )
            return self._fallback(
                shares,
                totals,
                names,
                months_used=months_used,
                warnings=warnings,
            )

        requested = int(clusters) if clusters is not None else None
        if requested is not None:
            k_values = [max(2, min(requested, max_k))]
        else:
            k_values = list(range(2, max_k + 1))

        best_model: KMeans | None = None
        best_labels: np.ndarray | None = None
        best_score = -1.0
        for k in k_values:
            model = KMeans(n_clusters=k, random_state=42, n_init=10)
            labels = model.fit_predict(shares.to_numpy(dtype=float))
            if len(set(labels.tolist())) < 2:
                continue
            score = float(silhouette_score(shares.to_numpy(dtype=float), labels))
            if score > best_score:
                best_model = model
                best_labels = labels
                best_score = score

        if best_model is None or best_labels is None:
            warnings.append(
                "Spending is too uniform to separate into multiple patterns; "
                "showing the overall spending mix."
            )
            return self._fallback(
                shares,
                totals,
                names,
                months_used=months_used,
                warnings=warnings,
            )

        overall = shares.mean(axis=0)
        labels = best_labels.tolist()
        used_labels: set[str] = set()
        patterns: list[SpendingPattern] = []

        for cluster_id, centroid in enumerate(best_model.cluster_centers_):
            centroid_series = pd.Series(centroid, index=shares.columns)
            label, description, top_categories = _pattern_label(names, centroid_series, overall)
            unique_label = label
            suffix = 2
            while unique_label in used_labels:
                unique_label = f"{label} ({suffix})"
                suffix += 1
            used_labels.add(unique_label)

            member_months = [
                shares.index[i] for i, value in enumerate(labels) if value == cluster_id
            ]
            average_spend = float(totals.loc[member_months].mean()) if member_months else 0.0
            patterns.append(
                SpendingPattern(
                    id=cluster_id,
                    label=unique_label,
                    description=description,
                    months_count=len(member_months),
                    average_monthly_spend=round(average_spend, 2),
                    top_categories=top_categories,
                )
            )

        assignments = [
            MonthAssignment(
                month=str(month),
                pattern_id=int(label),
                total_expense=round(float(totals.loc[month]), 2),
            )
            for month, label in zip(shares.index, labels, strict=True)
        ]

        current = assignments[-1]
        current_pattern = next(
            (pattern for pattern in patterns if pattern.id == current.pattern_id),
            None,
        )

        return ClusteringResult(
            current_month=current.month,
            current_pattern_id=current.pattern_id,
            current_pattern_label=current_pattern.label if current_pattern else None,
            current_total_expense=current.total_expense,
            patterns=patterns,
            assignments=assignments,
            months_used=months_used,
            silhouette=round(best_score, 4),
            insufficient_data=False,
            warnings=warnings,
        )

    @staticmethod
    def _fallback(
        shares: pd.DataFrame,
        totals: pd.Series,
        names: dict[str, str],
        *,
        months_used: int,
        warnings: list[str],
    ) -> ClusteringResult:
        overall = shares.mean(axis=0)
        label, description, top_categories = _pattern_label(names, overall, overall)
        pattern = SpendingPattern(
            id=0,
            label="Current spending mix",
            description=description or label,
            months_count=months_used,
            average_monthly_spend=round(float(totals.loc[shares.index].mean()), 2),
            top_categories=top_categories,
        )
        assignments = [
            MonthAssignment(
                month=str(month),
                pattern_id=0,
                total_expense=round(float(totals.loc[month]), 2),
            )
            for month in shares.index
        ]
        current = assignments[-1]
        return ClusteringResult(
            current_month=current.month,
            current_pattern_id=0,
            current_pattern_label=pattern.label,
            current_total_expense=current.total_expense,
            patterns=[pattern],
            assignments=assignments,
            months_used=months_used,
            silhouette=None,
            insufficient_data=True,
            warnings=warnings,
        )
