"""API v1 router."""

from fastapi import APIRouter

from . import anomaly, auth, budget, categorizer, forecast, health, insights, synthetic

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(synthetic.router)
api_router.include_router(categorizer.router)
api_router.include_router(forecast.router)
api_router.include_router(anomaly.router)
api_router.include_router(budget.router)
api_router.include_router(insights.router)
