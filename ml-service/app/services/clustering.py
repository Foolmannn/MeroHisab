"""Spending pattern orchestration."""

from __future__ import annotations

from ..cache import TTLCache
from ..config import Settings
from ..models.clustering import ClusteringResult, SpendingClusterer
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta
from .shared import make_cache_key


def analyze_spending_patterns(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    months: int,
    clusters: int | None,
) -> tuple[ClusteringResult, str, Meta]:
    currency = repository.get_profile(user_id).get("currency", "रू")

    key = make_cache_key(
        repository,
        user_id,
        "spending-patterns",
        months,
        clusters or "auto",
    )

    def build() -> ClusteringResult:
        # Fetch only on a cache miss so warm requests skip the table reads.
        return SpendingClusterer().analyze(
            repository.get_transactions(user_id),
            repository.get_categories(user_id),
            months=months,
            clusters=clusters,
            min_months=settings.ml_min_cluster_months,
            max_clusters=settings.ml_max_clusters,
        )

    result = cache.get_or_create(key, build)
    meta = Meta(
        source=repository.source,
        model_version=SpendingClusterer.version,
        sample_size=result.months_used,
        insufficient_data=result.insufficient_data,
        warnings=result.warnings,
    )
    return result, currency, meta
