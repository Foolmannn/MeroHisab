"""Aggregate insight orchestration for the future dashboard."""

from __future__ import annotations

from dataclasses import dataclass

from ..cache import TTLCache
from ..config import Settings
from ..models.clustering import ClusteringResult
from ..models.health import HealthResult
from ..models.savings import SavingsResult
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta
from .clustering import analyze_spending_patterns
from .health import score_financial_health
from .savings import predict_savings_goals
from .shared import MemoizingRepository, make_cache_key


@dataclass
class InsightsSummary:
    spending_patterns: ClusteringResult
    health: HealthResult
    savings_goals: SavingsResult
    currency: str


def build_insights_summary(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    months: int,
    clusters: int | None,
    health_months: int,
    savings_lookback_months: int,
) -> tuple[InsightsSummary, Meta]:
    # One request-scoped repository means the three features share a single
    # read of each table instead of fetching transactions three times.
    scoped = MemoizingRepository(repository)

    # Cache the composed summary too: a warm request costs one data-version
    # query and returns immediately, skipping all three feature pipelines.
    key = make_cache_key(
        scoped,
        user_id,
        "insights-summary",
        months,
        clusters or "auto",
        health_months,
        savings_lookback_months,
    )
    return cache.get_or_create(
        key,
        lambda: _compose_insights_summary(
            scoped,
            user_id,
            cache,
            settings,
            months=months,
            clusters=clusters,
            health_months=health_months,
            savings_lookback_months=savings_lookback_months,
        ),
    )


def _compose_insights_summary(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    months: int,
    clusters: int | None,
    health_months: int,
    savings_lookback_months: int,
) -> tuple[InsightsSummary, Meta]:
    patterns, currency, patterns_meta = analyze_spending_patterns(
        repository,
        user_id,
        cache,
        settings,
        months=months,
        clusters=clusters,
    )
    health, _, health_meta = score_financial_health(
        repository,
        user_id,
        cache,
        settings,
        months=health_months,
    )
    savings, _, savings_meta = predict_savings_goals(
        repository,
        user_id,
        cache,
        settings,
        goal_id=None,
        lookback_months=savings_lookback_months,
    )

    warnings: list[str] = []
    for source in (patterns_meta, health_meta, savings_meta):
        for warning in source.warnings:
            if warning not in warnings:
                warnings.append(warning)

    meta = Meta(
        source=repository.source,
        model_version="insights-v1",
        sample_size=months,
        insufficient_data=(
            patterns_meta.insufficient_data
            or health_meta.insufficient_data
            or savings_meta.insufficient_data
        ),
        warnings=warnings,
    )
    summary = InsightsSummary(
        spending_patterns=patterns,
        health=health,
        savings_goals=savings,
        currency=currency,
    )
    return summary, meta
