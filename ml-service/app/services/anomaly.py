"""Anomaly detection orchestration."""

from __future__ import annotations

from ..cache import TTLCache
from ..config import Settings
from ..models.anomaly import AnomalyDetector, AnomalyResult
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta
from .shared import make_cache_key


def detect_anomalies(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    lookback_days: int,
) -> tuple[AnomalyResult, Meta]:
    currency = repository.get_profile(user_id).get("currency", "रू")
    key = make_cache_key(repository, user_id, "anomaly", lookback_days, currency)

    def build() -> AnomalyResult:
        # Fetch only on a cache miss so warm requests skip the table read.
        return AnomalyDetector().detect(
            repository.get_transactions(user_id),
            lookback_days=lookback_days,
            min_samples=settings.ml_min_anomaly_samples,
            currency=currency,
        )

    result = cache.get_or_create(key, build)
    meta = Meta(
        source=repository.source,
        model_version=AnomalyDetector.version,
        sample_size=result.checked,
        insufficient_data=result.insufficient_data,
        warnings=result.warnings,
    )
    return result, meta
