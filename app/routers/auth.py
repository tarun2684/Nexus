"""Auth + invite endpoints (Sprint 5).

Register is invite-gated: no valid code -> no account. Login returns a JWT;
every protected endpoint resolves it via `get_current_user`.
"""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import settings
from app.db import get_session
from app.models import Invite, Profile, User
from app.services.security import (
    create_access_token,
    get_current_admin,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter(tags=["auth"])


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    display_name: str = Field(min_length=1, max_length=40)
    invite_code: str
    avatar: str = Field(default="steve", pattern="^(steve|creeper)$")


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=72)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    display_name: str
    role: str


class MeOut(BaseModel):
    id: str
    email: str
    display_name: str
    avatar: str
    role: str


class ProfileUpdateIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=40)
    avatar: str | None = Field(default=None, pattern="^(steve|creeper)$")


class InviteOut(BaseModel):
    code: str
    expires_at: datetime


async def _issue_token(user: User) -> TokenOut:
    return TokenOut(
        access_token=create_access_token(user.id, user.role),
        user_id=str(user.id),
        display_name=user.display_name,
        role=user.role,
    )


@router.post("/auth/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    """Create an account. Requires a valid, unredeemed invite code."""
    result = await session.exec(select(Invite).where(Invite.code == payload.invite_code))
    invite = result.first()
    if invite is None or not invite.is_valid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Registration requires a valid invite code",
        )

    existing = await session.exec(select(User).where(User.email == payload.email.lower()))
    if existing.first() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    try:
        hashed = hash_password(payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    user = User(
        email=payload.email.lower(),
        hashed_password=hashed,
        display_name=payload.display_name,
        avatar=payload.avatar,
    )
    session.add(user)
    # Auto-create the profile row on first login/registration (Sprint 5 plan item).
    session.add(Profile(user_id=user.id))
    invite.used_by = user.id
    await session.commit()
    await session.refresh(user)

    return await _issue_token(user)


@router.post("/auth/login", response_model=TokenOut)
async def login(payload: LoginIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    result = await session.exec(select(User).where(User.email == payload.email.lower()))
    user = result.first()
    if user is None or not user.hashed_password or not verify_password(
        payload.password, user.hashed_password
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bad email or password")
    return await _issue_token(user)


@router.get("/auth/me", response_model=MeOut)
async def me(user: User = Depends(get_current_user)) -> MeOut:
    return MeOut(
        id=str(user.id),
        email=user.email,
        display_name=user.display_name,
        avatar=user.avatar,
        role=user.role,
    )


@router.patch("/auth/me", response_model=MeOut)
async def update_me(
    payload: ProfileUpdateIn,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> MeOut:
    """Profile screen edits: display name + avatar picker (Steve/Creeper)."""
    if payload.display_name is not None:
        user.display_name = payload.display_name
    if payload.avatar is not None:
        user.avatar = payload.avatar
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return MeOut(
        id=str(user.id),
        email=user.email,
        display_name=user.display_name,
        avatar=user.avatar,
        role=user.role,
    )


@router.post("/invites", response_model=InviteOut, status_code=status.HTTP_201_CREATED)
async def create_invite(
    session: AsyncSession = Depends(get_session),
    admin: User = Depends(get_current_admin),
) -> InviteOut:
    """Admin-only: mint a single-use registration invite."""
    expires_at = datetime.now(UTC) + timedelta(days=settings.invite_ttl_days)
    invite = Invite(created_by=admin.id, expires_at=expires_at)
    session.add(invite)
    await session.commit()
    await session.refresh(invite)
    return InviteOut(code=invite.code, expires_at=invite.expires_at)


@router.post("/invites/{code}/redeem", response_model=TokenOut)
async def redeem_invite(
    code: str,
    payload: RegisterIn,
    session: AsyncSession = Depends(get_session),
) -> TokenOut:
    """Alias for register with the code in the path (plan's route shape)."""
    payload = payload.model_copy(update={"invite_code": code})
    return await register(payload, session)
