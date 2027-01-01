"""Invite-only account setup, registration, and login."""

import hmac
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import settings
from app.db import get_session
from app.models import Invite, Profile, User
from app.security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(tags=["auth"])


class AccountIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    display_name: str = Field(min_length=2, max_length=40)
    password: str = Field(min_length=10, max_length=200)
    avatar: str = Field(default="steve", pattern="^(steve|creeper)$")


class RegisterIn(AccountIn):
    invite_code: str = Field(min_length=8, max_length=64)


class BootstrapIn(AccountIn):
    bootstrap_key: str = Field(min_length=1, max_length=300)


class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class InviteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expires_in_days: int = Field(default=14, ge=1, le=90)


async def _create_account(payload: AccountIn, session: AsyncSession, role: str = "player") -> User:
    email = str(payload.email).strip().lower()
    prior = await session.exec(select(User).where(User.email == email))
    if prior.first():
        raise HTTPException(status_code=409, detail="An account already uses this email")
    user = User(
        email=email,
        display_name=payload.display_name.strip(),
        avatar=payload.avatar,
        role=role,
        password_hash=hash_password(payload.password),
    )
    session.add(user)
    await session.flush()
    session.add(Profile(user_id=user.id))
    return user


def _token_response(user: User) -> dict[str, str | dict[str, str]]:
    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
        "user": {
            "id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "avatar": user.avatar,
            "role": user.role,
        },
    }


@router.post("/auth/bootstrap", status_code=201)
async def bootstrap_admin(
    payload: BootstrapIn,
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> dict[str, str | dict[str, str]]:
    """Create the first administrator using a one-time out-of-band key."""
    if not settings.bootstrap_admin_key:
        raise HTTPException(status_code=503, detail="Admin bootstrap is not configured")
    if not hmac.compare_digest(payload.bootstrap_key, settings.bootstrap_admin_key):
        raise HTTPException(status_code=401, detail="Invalid bootstrap key")
    admins = await session.exec(select(User).where(User.role == "admin"))
    if admins.first():
        raise HTTPException(status_code=409, detail="An administrator is already configured")
    user = await _create_account(payload, session, role="admin")
    await session.commit()
    await session.refresh(user)
    return _token_response(user)


@router.post("/auth/register", status_code=201)
async def register(
    payload: RegisterIn,
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> dict[str, str | dict[str, str]]:
    result = await session.exec(select(Invite).where(Invite.code == payload.invite_code.strip()))
    invite = result.first()
    if invite is None or invite.used_by is not None:
        raise HTTPException(status_code=400, detail="Invite code is invalid or already used")
    expires_at = invite.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= datetime.now(UTC):
        raise HTTPException(status_code=400, detail="Invite code has expired")
    user = await _create_account(payload, session)
    invite.used_by = user.id
    session.add(invite)
    await session.commit()
    await session.refresh(user)
    return _token_response(user)


@router.post("/auth/login")
async def login(
    payload: LoginIn,
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> dict[str, str | dict[str, str]]:
    result = await session.exec(
        select(User).where(User.email == str(payload.email).strip().lower())
    )
    user = result.first()
    if (
        user is None
        or user.password_hash is None
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    return _token_response(user)


@router.get("/auth/me")
async def auth_me(user: User = Depends(get_current_user)) -> dict[str, str]:  # noqa: B008
    return {
        "id": str(user.id),
        "email": user.email,
        "display_name": user.display_name,
        "avatar": user.avatar,
        "role": user.role,
    }


@router.post("/invites", status_code=201)
async def create_invite(
    payload: InviteIn,
    user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> dict[str, str]:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Administrator access is required")
    code = secrets.token_urlsafe(18)
    expires_at = datetime.now(UTC) + timedelta(days=payload.expires_in_days)
    invite = Invite(
        code=code,
        created_by=user.id,
        expires_at=expires_at,
    )
    session.add(invite)
    await session.commit()
    return {"code": code, "expires_at": expires_at.isoformat()}


@router.post("/invites/{code}/redeem", status_code=201)
async def redeem_invite(
    code: str,
    payload: AccountIn,
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> dict[str, str | dict[str, str]]:
    """Redeem an invitation while creating the invited account."""
    return await register(RegisterIn(**payload.model_dump(), invite_code=code), session)
