"""Authentication probe used to verify a token without running a model."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from ...config import Settings
from ...dependencies import get_app_settings
from ...security import CurrentUser, get_current_user

router = APIRouter(tags=["auth"])


@router.get("/auth/whoami")
def whoami(
    user: CurrentUser = Depends(get_current_user),
    settings: Settings = Depends(get_app_settings),
) -> dict[str, Any]:
    """Return the identity the service resolved for this request.

    Handy for checking a token in isolation: if ``/forecast/expenses`` returns
    401 but this endpoint returns your user id, the token is fine and the
    problem is elsewhere.
    """
    return {
        "status": "ok",
        "user_id": user.id,
        "email": user.email,
        "auth_mode": user.mode,
        "environment": settings.environment,
        "auth_configured": bool(settings.jwks_url or settings.jwt_secret),
    }
