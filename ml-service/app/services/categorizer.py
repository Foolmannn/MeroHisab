"""Categorisation orchestration: load data, train/cache, predict."""

from __future__ import annotations

from ..cache import TTLCache
from ..config import Settings
from ..models.categorizer import Categorizer, CategoryPrediction
from ..repositories.base import FinancialRepository
from ..schemas.common import Meta, utcnow
from .shared import make_cache_key


def _train(
    repository: FinancialRepository,
    user_id: str,
    settings: Settings,
    *,
    cross_validate: bool = False,
) -> Categorizer:
    transactions = repository.get_transactions(user_id)
    categories = repository.get_categories(user_id)
    return Categorizer(min_samples=settings.ml_min_categorizer_samples).fit(
        transactions,
        categories,
        cross_validate=cross_validate,
    )


def get_categorizer(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    force: bool = False,
    cross_validate: bool = False,
) -> Categorizer:
    key = make_cache_key(repository, user_id, "categorizer")
    if force:
        model = _train(repository, user_id, settings, cross_validate=cross_validate)
        cache.set(key, model)
        return model
    return cache.get_or_create(
        key,
        lambda: _train(repository, user_id, settings, cross_validate=cross_validate),
    )


def categorize(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    note: str,
    source: str,
    tx_type: str,
) -> tuple[CategoryPrediction, Meta]:
    categories = repository.get_categories(user_id)
    model = get_categorizer(repository, user_id, cache, settings)

    prediction = model.predict(
        note=note,
        source=source,
        categories=categories,
        kind=tx_type,
    )

    personal_samples = model.personal_samples(tx_type)
    insufficient_data = personal_samples < settings.ml_min_categorizer_samples
    warnings: list[str] = []
    if not model.has_model(tx_type):
        warnings.append(
            f"Only {personal_samples} labelled {tx_type} rows are available; using keyword "
            f"fallback until at least {settings.ml_min_categorizer_samples} are present."
        )
    elif insufficient_data:
        warnings.append(
            f"Only {personal_samples} labelled {tx_type} rows are available; suggestions are "
            "currently driven by the built-in category rules."
        )

    return prediction, Meta(
        source=repository.source,
        model_version=model.version,
        trained_at=model.trained_at_for(tx_type) or model.trained_at or utcnow(),
        sample_size=personal_samples,
        insufficient_data=insufficient_data,
        warnings=warnings,
    )
