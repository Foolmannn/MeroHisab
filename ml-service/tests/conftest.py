from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.security import CurrentUser, get_current_user

TEST_USER_ID = "00000000-0000-0000-0000-000000000001"
OTHER_USER_ID = "00000000-0000-0000-0000-000000000002"


def make_settings(**overrides) -> Settings:
    values = {
        "environment": "test",
        "ml_default_data_source": "synthetic",
        "ml_synthetic_months": 18,
        "ml_synthetic_seed": 42,
        "ml_min_categorizer_samples": 50,
        "ml_min_forecast_months": 6,
        "ml_min_anomaly_samples": 30,
        "ml_min_budget_months": 2,
        "ml_cache_ttl_seconds": 900,
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


@pytest.fixture()
def settings() -> Settings:
    return make_settings()


@pytest.fixture()
def app(settings: Settings):
    application = create_app(settings)
    application.dependency_overrides[get_settings] = lambda: settings
    application.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=TEST_USER_ID,
        email="tester@example.com",
    )
    return application


@pytest.fixture()
def client(app):
    with TestClient(app) as test_client:
        yield test_client


def client_for(settings: Settings, user_id: str = TEST_USER_ID) -> TestClient:
    application = create_app(settings)
    application.dependency_overrides[get_settings] = lambda: settings
    application.dependency_overrides[get_current_user] = lambda: CurrentUser(id=user_id)
    return TestClient(application)
