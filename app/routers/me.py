"""User profile and state endpoints."""

from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db import get_session
from app.engine.time import TimeManager
from app.models import DailyLog, Profile, User
from app.security import get_current_user
from app.services.leaderboard import my_global_rank

router = APIRouter(tags=["me"])

time_manager = TimeManager()


class StateOut(BaseModel):
    """Current user state response."""

    model_config = {"from_attributes": True}

    user_id: UUID
    email: str
    role: str
    display_name: str
    avatar: str
    level: int
    total_xp: int
    coins: int
    trophies: int
    streak_count: int
    streak_longest: int
    last_active: date | None
    rank: int | None = None  # Global rank (Sprint 6)
    today_xp: int = 0
    quests_done_today: list[str] = []
    combos_fired_today: list[str] = []


@router.get("/me/state", response_model=StateOut)
async def get_user_state(
    user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008 - FastAPI's DI pattern
) -> StateOut:
    """Get current user state — profile + today's progress.

    Returns only the signed-in player's state.
    """
    user_id = user.id

    # Load user
    # Load profile
    profile_stmt = select(Profile).where(Profile.user_id == user_id)
    profile_result = await session.exec(profile_stmt)
    profile = profile_result.first()

    if not profile:
        profile = Profile(user_id=user_id)
        session.add(profile)
        await session.commit()
        await session.refresh(profile)

    today_ist = time_manager.today_ist()
    # Resolve a missed-day streak lazily on the first state read after a gap.
    # A player who completed yesterday keeps the streak until today's day ends.
    if profile.last_active is not None and profile.last_active < today_ist - timedelta(days=1):
        if profile.streak_count:
            profile.streak_count = 0
            await session.commit()
            await session.refresh(user)
            await session.refresh(profile)

    # Load today's daily log
    daily_log_stmt = select(DailyLog).where(DailyLog.user_id == user_id, DailyLog.date == today_ist)
    daily_log_result = await session.exec(daily_log_stmt)
    daily_log = daily_log_result.first()

    today_xp = daily_log.xp_earned if daily_log else 0
    quests_done = daily_log.quests_done if daily_log else []
    combos_fired = daily_log.combos if daily_log else []

    rank = await my_global_rank(session, user_id)

    return StateOut(
        user_id=user.id,
        email=user.email,
        role=user.role,
        display_name=user.display_name,
        avatar=user.avatar,
        level=profile.level,
        total_xp=profile.total_xp,
        coins=profile.coins,
        trophies=profile.trophies,
        streak_count=profile.streak_count,
        streak_longest=profile.streak_longest,
        last_active=profile.last_active,
        rank=rank,
        today_xp=today_xp,
        quests_done_today=quests_done,
        combos_fired_today=combos_fired,
    )


class ProfileUpdateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    display_name: str = Field(min_length=2, max_length=40)
    avatar: str = Field(pattern="^(steve|creeper)$")


@router.patch("/me/profile")
async def update_profile(
    payload: ProfileUpdateIn,
    user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> dict[str, str]:
    user.display_name = payload.display_name.strip()
    user.avatar = payload.avatar
    session.add(user)
    await session.commit()
    return {"display_name": user.display_name, "avatar": user.avatar}
