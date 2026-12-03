"""Categorisation endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from ...cache import TTLCache
from ...config import Settings
from ...dependencies import get_app_settings, get_cache, get_repository
from ...repositories.base import FinancialRepository
from ...schemas.categorizer import (
    CategorizeData,
    CategorizeRequest,
    CategorizeResponse,
    CategoryAlternative,
    TrainData,
    TrainResponse,
)
from ...schemas.common import Meta, utcnow
from ...security import CurrentUser, get_current_user
from ...services.categorizer import categorize, get_categorizer

router = APIRouter(tags=["categorizer"])


@router.post("/categorize", response_model=CategorizeResponse)
def categorize_endpoint(
    payload: CategorizeRequest,
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> CategorizeResponse:
    prediction, meta = categorize(
        repository,
        user.id,
        cache,
        settings,
        note=payload.note,
        source=payload.source,
        tx_type=payload.type,
    )
    return CategorizeResponse(
        data=CategorizeData(
            category_id=prediction.category_id,
            category_name=prediction.category_name,
            confidence=prediction.confidence,
            method=prediction.method,
            alternatives=[
                CategoryAlternative(
                    category_id=item.category_id,
                    category_name=item.category_name,
                    confidence=item.confidence,
                )
                for item in prediction.alternatives
            ],
        ),
        meta=meta,
    )


@router.post("/categorize/train", response_model=TrainResponse)
def train_categorizer_endpoint(
    user: CurrentUser = Depends(get_current_user),
    repository: FinancialRepository = Depends(get_repository),
    cache: TTLCache = Depends(get_cache),
    settings: Settings = Depends(get_app_settings),
) -> TrainResponse:
    model = get_categorizer(
        repository,
        user.id,
        cache,
        settings,
        force=True,
        cross_validate=True,
    )
    categories = repository.get_categories(user.id)
    names = {str(category["id"]): str(category["name"]) for category in categories}
    classes: list[str] = []
    for class_id in model.classes:
        name = names.get(class_id, class_id)
        if name not in classes:
            classes.append(name)
    warnings = []
    if not model.trained:
        warnings.append(
            f"Only {model.samples} labelled rows are available; "
            f"need at least {settings.ml_min_categorizer_samples} to train."
        )
    meta = Meta(
        source=repository.source,
        model_version=model.version,
        trained_at=model.trained_at or utcnow(),
        sample_size=model.samples,
        insufficient_data=not model.trained,
        warnings=warnings,
    )
    return TrainResponse(
        data=TrainData(
            trained=model.trained,
            samples=model.samples,
            classes=classes,
            seeded_samples=model.seeded_samples("expense") + model.seeded_samples("income"),
            train_accuracy=model.train_accuracy,
            cv_accuracy=model.cv_accuracy,
        ),
        meta=meta,
    )
