from __future__ import annotations

from pathlib import Path

from app.config import ENV_FILES, REPO_ROOT, SERVICE_DIR, Settings


def test_env_files_are_absolute_and_service_local():
    assert SERVICE_DIR.name == "ml-service"
    assert SERVICE_DIR.is_absolute()
    assert ENV_FILES == (REPO_ROOT / ".env", SERVICE_DIR / ".env")
    assert all(Path(path).is_absolute() for path in ENV_FILES)


def test_cwd_does_not_change_env_file_resolution(monkeypatch, tmp_path):
    # `npm run ml:dev` runs from the repository root with --app-dir ml-service.
    # Settings must still point at ml-service/.env.
    monkeypatch.chdir(tmp_path)
    assert Settings.model_config["env_file"] == ENV_FILES


def test_settings_can_be_built_without_any_env_file():
    settings = Settings(_env_file=None, environment="test")
    assert settings.environment == "test"
    assert settings.ml_allow_debug_user is False
    assert settings.ml_default_data_source == "synthetic"
    assert settings.supabase_url == ""
    assert settings.jwks_url is None
    assert settings.issuer is None
