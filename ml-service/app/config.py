"""Application configuration.

All secrets are read from the environment (or a local ``.env`` that is never
committed). The service-role key and database DSN must never be exposed to the
React application.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve ``.env`` files from the package location, not the current working
# directory. ``npm run ml:dev`` starts uvicorn from the repository root with
# ``--app-dir ml-service``; using relative paths there silently skipped
# ``ml-service/.env`` (so ML_ALLOW_DEBUG_USER and friends never applied).
SERVICE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = SERVICE_DIR.parent
ENV_FILES = (REPO_ROOT / ".env", SERVICE_DIR / ".env")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        # Later files win, so a service-local value overrides the root file.
        env_file=ENV_FILES,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    environment: Literal["development", "test", "production"] = "development"
    log_level: str = "INFO"

    # Supabase / Postgres -----------------------------------------------------
    supabase_url: str = Field(
        default="",
        validation_alias=AliasChoices("SUPABASE_URL", "VITE_SUPABASE_URL"),
    )
    supabase_service_role_key: SecretStr | None = None
    supabase_jwt_secret: SecretStr | None = None
    database_url: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("DATABASE_URL", "SUPABASE_DB_URL"),
    )

    # Auth --------------------------------------------------------------------
    jwt_audience: str = "authenticated"
    ml_allow_debug_user: bool = False
    ml_debug_user_id: str | None = None

    # HTTP --------------------------------------------------------------------
    cors_origins: str = "http://127.0.0.1:5500,http://localhost:5500"

    # Data source -------------------------------------------------------------
    ml_default_data_source: Literal["synthetic", "live"] = "synthetic"

    # Model thresholds / tuning ----------------------------------------------
    ml_cache_ttl_seconds: int = 900
    ml_min_categorizer_samples: int = 50
    ml_min_forecast_months: int = 6
    ml_min_anomaly_samples: int = 30
    ml_min_budget_months: int = 2
    ml_anomaly_lookback_days: int = 90
    ml_min_cluster_months: int = 6
    ml_max_clusters: int = 5
    ml_min_health_months: int = 3
    ml_health_lookback_months: int = 6
    ml_savings_lookback_months: int = 3
    ml_synthetic_months: int = 18
    ml_synthetic_seed: int = 42

    @field_validator("environment", mode="before")
    @classmethod
    def _normalise_environment(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("cors_origins")
    @classmethod
    def _strip_origins(cls, value: str) -> str:
        return value.strip()

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def database_dsn(self) -> str | None:
        return self.database_url.get_secret_value() if self.database_url else None

    @property
    def service_role_key(self) -> str | None:
        return (
            self.supabase_service_role_key.get_secret_value()
            if self.supabase_service_role_key
            else None
        )

    @property
    def jwt_secret(self) -> str | None:
        return self.supabase_jwt_secret.get_secret_value() if self.supabase_jwt_secret else None

    @property
    def jwks_url(self) -> str | None:
        if not self.supabase_url:
            return None
        return f"{self.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"

    @property
    def issuer(self) -> str | None:
        if not self.supabase_url:
            return None
        return f"{self.supabase_url.rstrip('/')}/auth/v1"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
