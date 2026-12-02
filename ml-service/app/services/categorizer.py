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
) -> Categorizer:
    transactions = repository.get_transactions(user_id)
    categories = repository.get_categories(user_id)
    return Categorizer(min_samples=settings.ml_min_categorizer_samples).fit(
        transactions,
        categories,
    )


def get_categorizer(
    repository: FinancialRepository,
    user_id: str,
    cache: TTLCache,
    settings: Settings,
    *,
    force: bool = False,
) -> Categorizer:
    key = make_cache_key(repository, user_id, "categorizer")
    if force:
        model = _train(repository, user_id, settings)
        cache.set(key, model)
        return model
    return cache.get_or_create(key, lambda: _train(repository, user_id, settings))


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

    if tx_type == "income":
        model = Categorizer(min_samples=settings.ml_min_categorizer_samples)
        prediction = model.predict_keywords(note=note, source=source, categories=categories)
        return prediction, Meta(
            source=repository.source,
            model_version=model.version,
            sample_size=0,
            insufficient_data=True,
            warnings=["Income categorisation currently uses keyword rules."],
        )

    model = get_categorizer(repository, user_id, cache, settings)
    prediction = model.predict(note=note, source=source, categories=categories)
    warnings = []
    if not model.trained:
        warnings.append(
            f"Only {model.samples} labelled expense rows are available; using keyword fallback "
            f"until at least {settings.ml_min_categorizer_samples} are present."
        )
    return prediction, Meta(
        source=repository.source,
        model_version=model.version,
        trained_at=model.trained_at or utcnow(),
        sample_size=model.samples,
        insufficient_data=not model.trained,
        warnings=warnings,
    )
