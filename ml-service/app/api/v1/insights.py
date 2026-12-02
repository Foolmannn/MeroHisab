"""Stage 7 insight endpoints: patterns, health score and savings projections."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from ...cache import TTLCache
from ...config import Settings
from ...dependencies import get_app_settings, get_cache, get_repository
from ...models.clustering import ClusteringResult
from ...models.health import HealthResult
from ...models.savings import SavingsResult
from ...repositories.base import FinancialRepository
from ...schemas.insights import (
    GoalPrediction,
    HealthComponent,
    HealthScoreData,
    HealthScoreResponse,
    InsightsSummaryData,
    InsightsSummaryResponse,
    MonthAssignment,
    PatternCategory,
    SavingsGoalsData,
    SavingsGoalsResponse,
    SpendingPattern,
    SpendingPatternsData,
    SpendingPatternsResponse,
)
from ...security import CurrentUser, get_current_user
from ...services.clustering import analyze_spending_patterns
from ...services.health import score_financial_health
from ...services.insights import build_insights_summary
from ...services.savings import predict_savings_goals

router = APIRouter(tags=["insights"], prefix="/insights")


def _pattern_categories(categories) -> list[PatternCategory]:
    return [
        PatternCategory(
            category_id=item.category_id,
            category_name=item.category_name,
            share=item.share,
        )
        for item in categories
    ]


def _patterns_data(result: ClusteringResult, currency: str) -> SpendingPatternsData:
    return SpendingPatternsData(
        current_month=result.current_month,
        current_pattern_id=result.current_pattern_id,
        current_pattern_label=result.current_pattern_label,
        current_total_expense=result.current_total_expense,
        patterns=[
            SpendingPattern(
                id=pattern.id,
                label=pattern.label,
                description=pattern.description,
                months_count=pattern.months_count,
                average_monthly_spend=pattern.average_monthly_spend,
                top_categories=_pattern_categories(pattern.top_categories),
            )
            for pattern in result.patterns
        ],
        assignments=[
            MonthAssignment(
                month=item.month,
                pattern_id=item.pattern_id,
                total_expense=item.total_expense,
            )
            for item in result.assignments
        ],
        months_used=result.months_used,
        silhouette=result.silhouette,
        currency=currency,
    )


def _health_data(result: HealthResult) -> HealthScoreData:
    return HealthScoreData(
        score=result.score,
        grade=result.grade,
        status=result.status,
        period_months=result.period_months,
        components=[
            HealthComponent(
                key=item.key,
                label=item.label,
                score=item.score,
                weight=item.weight,
                weight_used=item.weight_used,
                value=item.value,
                status=item.status,
                explanation=item.explanation,
            )
            for item in result.components
        ],
        currency=result.currency,
    )


def _savings_data(result: SavingsResult) -> SavingsGoalsData:
    return SavingsGoalsData(
        goals=[
            GoalPrediction(
                goal_id=item.goal_id,
                name=item.name,
                target_amount=item.target_amount,
                saved_amount=item.saved_amount,
                remaining_amount=item.remaining_amount,
                percent_complete=item.percent_complete,
                monthly_rate=item.monthly_rate,
                rate_source=item.rate_source,
                projected_date=item.projected_date,
                projected_months=item.projected_months,
                target_date=item.target_date,
                required_monthly=item.required_monthly,
                status=item.status,
                on_track=item.on_track,
                confidence=item.confidence,
                rationale=item.rationale,
            )
            for item in result.goals
        ],
        active_goals=result.active_goals,
        total_target=result.total_target,
        total_saved=result.total_saved,
        total_remaining=result.total_remaining,
        monthly_capacity=result.monthly_capacity,
        total_required_monthly=result.total_required_monthly,
        currency=result.currency,
    )


@router.get("/spending-patterns", response_model=SpendingPatternsResponse)
def spending_patterns_endpoint(
    months: int = Query(default=12, ge=3, le=36),
    clusters: int | None = Query(default=None, ge=2, le=5),
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> SpendingPatternsResponse:
    result, currency, meta = analyze_spending_patterns(
        repository,
        user.id,
        cache,
        settings,
        months=months,
        clusters=clusters,
    )
    return SpendingPatternsResponse(
        data=_patterns_data(result, currency),
        meta=meta,
    )


@router.get("/health-score", response_model=HealthScoreResponse)
def health_score_endpoint(
    months: int | None = Query(default=None, ge=3, le=12),
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> HealthScoreResponse:
    resolved_months = months or settings.ml_health_lookback_months
    result, _, meta = score_financial_health(
        repository,
        user.id,
        cache,
        settings,
        months=resolved_months,
    )
    return HealthScoreResponse(data=_health_data(result), meta=meta)


@router.get("/savings-goals", response_model=SavingsGoalsResponse)
def savings_goals_endpoint(
    goal_id: str | None = Query(default=None),
    lookback_months: int | None = Query(default=None, ge=1, le=12),
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> SavingsGoalsResponse:
    resolved_lookback = lookback_months or settings.ml_savings_lookback_months
    result, _, meta = predict_savings_goals(
        repository,
        user.id,
        cache,
        settings,
        goal_id=goal_id,
        lookback_months=resolved_lookback,
    )
    return SavingsGoalsResponse(data=_savings_data(result), meta=meta)


@router.get("/summary", response_model=InsightsSummaryResponse)
def insights_summary_endpoint(
    months: int = Query(default=12, ge=3, le=36),
    clusters: int | None = Query(default=None, ge=2, le=5),
    health_months: int | None = Query(default=None, ge=3, le=12),
    savings_lookback_months: int | None = Query(default=None, ge=1, le=12),
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> InsightsSummaryResponse:
    summary, meta = build_insights_summary(
        repository,
        user.id,
        cache,
        settings,
        months=months,
        clusters=clusters,
        health_months=health_months or settings.ml_health_lookback_months,
        savings_lookback_months=(savings_lookback_months or settings.ml_savings_lookback_months),
    )
    return InsightsSummaryResponse(
        data=InsightsSummaryData(
            health=_health_data(summary.health),
            spending_patterns=_patterns_data(summary.spending_patterns, summary.currency),
            savings_goals=_savings_data(summary.savings_goals),
        ),
        meta=meta,
    )
