"""Password hashing and signed bearer-token helpers for invite-only accounts."""

import base64
import hashlib
import hmac
import json
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import settings
from app.db import get_session
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False)
PBKDF2_ROUNDS = 310_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ROUNDS)
    return f"pbkdf2_sha256${PBKDF2_ROUNDS}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        method, rounds_text, salt_text, digest_text = encoded.split("$", 3)
        if method != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), _unb64(salt_text), int(rounds_text)
        )
        return hmac.compare_digest(_b64(digest), digest_text)
    except (ValueError, TypeError):
        return False


def create_access_token(user_id: UUID) -> str:
    now = datetime.now(UTC)
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64(
        json.dumps(
            {
                "sub": str(user_id),
                "iat": int(now.timestamp()),
                "exp": int((now + timedelta(minutes=settings.auth_token_ttl_minutes)).timestamp()),
            },
            separators=(",", ":"),
        ).encode()
    )
    message = f"{header}.{payload}"
    signature = hmac.new(settings.auth_secret.encode(), message.encode(), hashlib.sha256).digest()
    return f"{message}.{_b64(signature)}"


def decode_access_token(token: str) -> UUID:
    try:
        header, payload, supplied_signature = token.split(".", 2)
        message = f"{header}.{payload}"
        expected = _b64(
            hmac.new(settings.auth_secret.encode(), message.encode(), hashlib.sha256).digest()
        )
        if not hmac.compare_digest(expected, supplied_signature):
            raise ValueError("invalid signature")
        token_header: dict[str, Any] = json.loads(_unb64(header))
        claims: dict[str, Any] = json.loads(_unb64(payload))
        if token_header.get("alg") != "HS256" or int(claims["exp"]) <= int(
            datetime.now(UTC).timestamp()
        ):
            raise ValueError("expired or unsupported token")
        return UUID(claims["sub"])
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired access token") from exc


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=401,
            detail="Sign in to continue",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = decode_access_token(credentials.credentials)
    user = await session.get(User, user_id)
    if user is None or user.password_hash is None:
        raise HTTPException(status_code=401, detail="Account is unavailable")
    return user


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def _unb64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
