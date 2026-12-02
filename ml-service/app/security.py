"""Supabase JWT authentication.

The frontend sends its Supabase access token as ``Authorization: Bearer ...``.
The token signature is verified locally against the project's JWKS (or, for
legacy projects, the configured JWT secret). The ``sub`` claim is the only
source of the caller's user id — never a body or query parameter.
"""

from __future__ import annotations

from dataclasses import dataclass

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from jwt.exceptions import (
    ExpiredSignatureError,
    ImmatureSignatureError,
    InvalidAudienceError,
    InvalidIssuerError,
    InvalidSignatureError,
    PyJWKClientConnectionError,
    PyJWKClientError,
)

from .config import Settings
from .errors import UnauthorizedError

_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: str | None = None
    # "jwt" for a verified Supabase token, "debug" for the local bypass.
    mode: str = "jwt"


class JwtVerifier:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._jwks_client: PyJWKClient | None = None

    def _client(self) -> PyJWKClient:
        jwks_url = self._settings.jwks_url
        if not jwks_url:
            raise UnauthorizedError(
                "Authentication is not configured",
                details={"hint": "Set SUPABASE_URL (or VITE_SUPABASE_URL) in ml-service/.env."},
            )
        if self._jwks_client is None:
            # cache_keys keeps signing keys in memory between requests.
            self._jwks_client = PyJWKClient(jwks_url, cache_keys=True, lifespan=300)
        return self._jwks_client

    def _decode(self, token: str, key: object, algorithms: list[str]) -> dict:
        try:
            return jwt.decode(
                token,
                key,  # type: ignore[arg-type]
                algorithms=algorithms,
                audience=self._settings.jwt_audience,
                issuer=self._settings.issuer,
                options={"require": ["exp", "sub"]},
            )
        except ExpiredSignatureError as exc:
            raise UnauthorizedError(
                "Token has expired. Sign in again to get a fresh access token."
            ) from exc
        except ImmatureSignatureError as exc:
            raise UnauthorizedError("Token is not valid yet (nbf is in the future).") from exc
        except InvalidAudienceError as exc:
            raise UnauthorizedError(
                f"Token audience does not match '{self._settings.jwt_audience}'."
            ) from exc
        except InvalidIssuerError as exc:
            raise UnauthorizedError(
                "Token issuer does not match this Supabase project. "
                "Check SUPABASE_URL in ml-service/.env."
            ) from exc
        except InvalidSignatureError as exc:
            raise UnauthorizedError(
                "Invalid token signature. Copy the current access token from the "
                "browser session, and make sure it belongs to this project."
            ) from exc
        except jwt.PyJWTError as exc:
            raise UnauthorizedError(f"Invalid token: {exc}") from exc

    def verify(self, token: str) -> CurrentUser:
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError as exc:
            raise UnauthorizedError("Bearer token is malformed (not a JWT).") from exc

        algorithm = header.get("alg")
        secret = self._settings.jwt_secret

        if secret:
            if algorithm != "HS256":
                raise UnauthorizedError(
                    f"Token uses {algorithm}, but SUPABASE_JWT_SECRET only verifies HS256. "
                    "Clear SUPABASE_JWT_SECRET to verify against the project JWKS."
                )
            payload = self._decode(token, secret, ["HS256"])
        else:
            if algorithm == "HS256":
                raise UnauthorizedError(
                    "Token uses HS256, but this project's JWKS exposes asymmetric keys. "
                    "Copy a current access token, or set SUPABASE_JWT_SECRET for a legacy project."
                )
            try:
                signing_key = self._client().get_signing_key_from_jwt(token)
            except PyJWKClientConnectionError as exc:
                raise UnauthorizedError(
                    "Could not reach the Supabase signing keys (JWKS). "
                    "Check network access to SUPABASE_URL."
                ) from exc
            except PyJWKClientError as exc:
                raise UnauthorizedError(
                    "Token signing key (kid) is not published by this Supabase project. "
                    "The token probably belongs to a different project or was signed "
                    "before the project's signing keys were rotated."
                ) from exc
            payload = self._decode(token, signing_key.key, [signing_key.algorithm_name])

        subject = payload.get("sub")
        if not subject:
            raise UnauthorizedError("Token is missing the subject (sub) claim.")
        return CurrentUser(id=str(subject), email=payload.get("email"))


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> CurrentUser:
    settings: Settings = request.app.state.settings
    if credentials is None:
        header = request.headers.get("authorization")
        if header and not header.lower().startswith("bearer "):
            raise UnauthorizedError(
                "Authorization header must use the Bearer scheme.",
                details={"expected": "Authorization: Bearer <supabase-access-token>"},
            )

        # Local development convenience only. Never enabled in production.
        if (
            settings.ml_allow_debug_user
            and settings.environment != "production"
            and settings.ml_debug_user_id
        ):
            return CurrentUser(id=str(settings.ml_debug_user_id), mode="debug")

        details = {"expected": "Authorization: Bearer <supabase-access-token>"}
        if settings.environment != "production":
            details["debug_bypass"] = (
                "ML_ALLOW_DEBUG_USER is enabled but ML_DEBUG_USER_ID is empty"
                if settings.ml_allow_debug_user
                else "Set ML_ALLOW_DEBUG_USER=true and ML_DEBUG_USER_ID in "
                "ml-service/.env, or send a Supabase access token (development only)"
            )
        raise UnauthorizedError("Missing bearer token", details=details)

    verifier = getattr(request.app.state, "jwt_verifier", None)
    if verifier is None:
        verifier = JwtVerifier(settings)
        request.app.state.jwt_verifier = verifier
    return verifier.verify(credentials.credentials)
