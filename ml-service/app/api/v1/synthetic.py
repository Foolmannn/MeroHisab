"""Synthetic-data bootstrap endpoint."""

from __future__ import annotations

import hashlib

from fastapi import APIRouter, Depends

from ...config import Settings
from ...dependencies import get_app_settings
from ...schemas.common import Meta
from ...schemas.synthetic import (
    SyntheticBudget,
    SyntheticCategory,
    SyntheticData,
    SyntheticRequest,
    SyntheticResponse,
    SyntheticTransaction,
)
from ...security import CurrentUser, get_current_user
from ...services.synthetic import generate_dataset

router = APIRouter(tags=["synthetic"])


@router.post("/synthetic/transactions", response_model=SyntheticResponse)
def synthetic_transactions(
    payload: SyntheticRequest,
    user: CurrentUser = Depends(get_current_user),
    settings: Settings = Depends(get_app_settings),
) -> SyntheticResponse:
    digest = hashlib.sha256(user.id.encode("utf-8")).hexdigest()
    seed = (payload.seed + int(digest[:8], 16)) % (2**32)
    dataset = generate_dataset(
        seed=seed,
        months=payload.months,
        end_month=payload.end_month,
    )
    return SyntheticResponse(
        data=SyntheticData(
            transactions=[SyntheticTransaction(**row) for row in dataset["transactions"]],
            categories=[SyntheticCategory(**row) for row in dataset["categories"]],
            budgets=[SyntheticBudget(**row) for row in dataset["budgets"]],
            known_anomaly_ids=dataset["known_anomaly_ids"],
            end_month=dataset["end_month"],
        ),
        meta=Meta(
            source="synthetic",
            model_version="synthetic-v1",
            sample_size=len(dataset["transactions"]),
            warnings=[
                "Synthetic rows are generated in memory only and are never written to Supabase."
            ],
        ),
    )
