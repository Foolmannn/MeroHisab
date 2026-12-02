from __future__ import annotations

import time

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt import PyJWKClient

from app.main import create_app
from app.security import CurrentUser, JwtVerifier

from .conftest import TEST_USER_ID, client_for, make_settings

HS256_SECRET = "local-test-secret-0123456789abcdef"


def test_missing_token_is_rejected(settings):
    app = create_app(settings)
    with TestClient(app) as client:
        response = client.get("/api/v1/model-status")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


def test_invalid_token_is_rejected(settings):
    app = create_app(settings)
    with TestClient(app) as client:
        response = client.get(
            "/api/v1/model-status",
            headers={"Authorization": "Bearer not-a-real-token"},
        )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


def test_debug_user_is_development_only():
    development = make_settings(
        environment="development",
        ml_allow_debug_user=True,
        ml_debug_user_id=TEST_USER_ID,
    )
    with TestClient(create_app(development)) as client:
        response = client.get("/api/v1/model-status")
    assert response.status_code == 200

    production = make_settings(
        environment="production",
        ml_allow_debug_user=True,
        ml_debug_user_id=TEST_USER_ID,
    )
    with TestClient(create_app(production)) as client:
        response = client.get("/api/v1/model-status")
    assert response.status_code == 401


def test_valid_hs256_token_is_accepted():
    secret = HS256_SECRET
    settings = make_settings(supabase_jwt_secret=secret)
    token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "email": "tester@example.com",
            "exp": int(time.time()) + 300,
        },
        secret,
        algorithm="HS256",
    )
    with TestClient(create_app(settings)) as client:
        response = client.get(
            "/api/v1/model-status",
            headers={"Authorization": f"Bearer {token}"},
        )
    assert response.status_code == 200
    assert response.json()["user_id"] == TEST_USER_ID


def test_es256_token_is_verified_with_jwks(monkeypatch):
    """New Supabase projects sign access tokens with ES256, not HS256."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    settings = make_settings(supabase_url="https://example.supabase.co")
    token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "iss": "https://example.supabase.co/auth/v1",
            "email": "tester@example.com",
            "exp": int(time.time()) + 300,
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "test-key"},
    )

    class SigningKey:
        key = private_key.public_key()
        algorithm_name = "ES256"

    monkeypatch.setattr(
        PyJWKClient,
        "get_signing_key_from_jwt",
        lambda self, _token: SigningKey(),
    )

    user = JwtVerifier(settings).verify(token)
    assert user.id == TEST_USER_ID
    assert user.email == "tester@example.com"
    assert user.mode == "jwt"


def test_token_signed_with_another_secret_is_rejected():
    settings = make_settings(supabase_jwt_secret=HS256_SECRET)
    token = jwt.encode(
        {"sub": TEST_USER_ID, "aud": "authenticated", "exp": int(time.time()) + 300},
        "a-different-secret-0123456789abcdef",
        algorithm="HS256",
    )
    with TestClient(create_app(settings)) as client:
        response = client.get(
            "/api/v1/model-status",
            headers={"Authorization": f"Bearer {token}"},
        )
    assert response.status_code == 401
    assert "signature" in response.json()["error"]["message"].lower()


def test_hs256_token_against_jwks_project_is_explained():
    settings = make_settings(supabase_url="https://example.supabase.co")
    token = jwt.encode(
        {"sub": TEST_USER_ID, "aud": "authenticated", "exp": int(time.time()) + 300},
        HS256_SECRET,
        algorithm="HS256",
    )
    with TestClient(create_app(settings)) as client:
        response = client.get(
            "/api/v1/model-status",
            headers={"Authorization": f"Bearer {token}"},
        )
    assert response.status_code == 401
    assert "JWKS" in response.json()["error"]["message"]


def test_issuer_mismatch_is_reported():
    settings = make_settings(
        supabase_url="https://example.supabase.co",
        supabase_jwt_secret=HS256_SECRET,
    )
    token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "iss": "https://someone-else.supabase.co/auth/v1",
            "exp": int(time.time()) + 300,
        },
        HS256_SECRET,
        algorithm="HS256",
    )
    with TestClient(create_app(settings)) as client:
        response = client.get(
            "/api/v1/model-status",
            headers={"Authorization": f"Bearer {token}"},
        )
    assert response.status_code == 401
    assert "issuer" in response.json()["error"]["message"].lower()


def test_expired_token_is_rejected():
    secret = HS256_SECRET
    settings = make_settings(supabase_jwt_secret=secret)
    token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "aud": "authenticated",
            "exp": int(time.time()) - 60,
        },
        secret,
        algorithm="HS256",
    )
    with TestClient(create_app(settings)) as client:
        response = client.get(
            "/api/v1/model-status",
            headers={"Authorization": f"Bearer {token}"},
        )
    assert response.status_code == 401
    assert "expired" in response.json()["error"]["message"].lower()


def test_token_without_bearer_scheme_is_explained(settings):
    with TestClient(create_app(settings)) as client:
        response = client.get(
            "/api/v1/model-status",
            headers={"Authorization": "abc.def.ghi"},
        )
    assert response.status_code == 401
    body = response.json()["error"]
    assert "Bearer" in body["message"]
    assert body["details"]["expected"].startswith("Authorization: Bearer")


def test_debug_bypass_reports_mode(settings):
    debug = make_settings(
        environment="development",
        ml_allow_debug_user=True,
        ml_debug_user_id=TEST_USER_ID,
    )
    with TestClient(create_app(debug)) as client:
        response = client.get("/api/v1/auth/whoami")
    assert response.status_code == 200
    body = response.json()
    assert body["user_id"] == TEST_USER_ID
    assert body["auth_mode"] == "debug"


def test_whoami_reports_the_authenticated_user(client):
    response = client.get("/api/v1/auth/whoami")
    assert response.status_code == 200
    body = response.json()
    assert body["user_id"] == TEST_USER_ID
    assert body["auth_mode"] == "jwt"
    assert "auth_configured" in body


def test_whoami_reports_auth_configuration():
    settings = make_settings(supabase_url="https://example.supabase.co")
    with client_for(settings) as client:
        response = client.get("/api/v1/auth/whoami")
    assert response.status_code == 200
    assert response.json()["auth_configured"] is True


def test_authenticated_user_is_forwarded(client):
    response = client.get("/api/v1/model-status")
    assert response.status_code == 200
    assert response.json()["user_id"] == TEST_USER_ID


def test_current_user_shape():
    user = CurrentUser(id=TEST_USER_ID)
    assert user.email is None
