"""Quest completion and penalty endpoints."""

import re
from datetime import datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import settings
from app.db import get_session
from app.engine.time import IST, TimeManager
from app.models import DailyLog, Event, Profile, Quest, User
from app.security import get_current_user
from app.services.game import GameService
from app.services.leaderboard import record_award
from app.services.ratelimit import check_rate_limit

router = APIRouter(tags=["quests"])

time_manager = TimeManager()
game_service = GameService()


def _suspicious_note_flags(notes: str | None) -> list[str]:
    """Record common reward-tampering phrases for review without changing awards."""
    if not notes:
        return []
    patterns = {
        "instruction_override": (
            r"\b(ignore|override|bypass)\b.{0,40}\b(instructions?|rules?|system)\b"
        ),
        "reward_request": r"\b(award|grant|give|add)\b.{0,40}\b(xp|coins?|rewards?)\b",
        "large_reward_value": r"\b\d{4,}\s*(xp|coins?)\b",
    }
    lowered = notes.lower()
    return [name for name, pattern in patterns.items() if re.search(pattern, lowered)]


class CompleteQuestIn(BaseModel):
    """Request to complete a quest."""

    model_config = ConfigDict(extra="forbid")

    # No XP/coins sent - loaded from DB server-side (anti-cheat)
    notes: str | None = None
    client_request_id: UUID | None = None


class CompleteQuestOut(BaseModel):
    """Response after completing a quest."""

    success: bool
    xp_earned: int
    coins_earned: int
    new_total_xp: int
    old_level: int
    new_level: int
    leveled_up: bool
    streak_count: int
    combo_multiplier: float
    achievements_unlocked: list[str]
    message: str


class ApplyPenaltyIn(BaseModel):
    """Request to apply a penalty."""

    model_config = ConfigDict(extra="forbid")

    reason: str | None = None


class ApplyPenaltyOut(BaseModel):
    """Response after applying a penalty."""

    success: bool
    xp_lost: int
    coins_lost: int
    new_total_xp: int
    old_level: int
    new_level: int
    level_lost: bool
    reason: str


@router.post("/quests/{quest_id}/complete", response_model=CompleteQuestOut)
async def complete_quest(
    quest_id: str,
    payload: CompleteQuestIn,
    user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008 - FastAPI's DI pattern
) -> CompleteQuestOut:
    """Complete a quest and earn rewards.

    XP/coins are loaded from the DB - client cannot propose values (anti-cheat).
    Awards XP to the authenticated user.
    """
    user_id = user.id
    await check_rate_limit(str(user_id), settings.rate_limit_per_minute)

    if payload.client_request_id:
        prior = await session.exec(
            select(Event).where(Event.client_request_id == payload.client_request_id)
        )
        prior_event = prior.first()
        if prior_event:
            cached_response = prior_event.meta.get("response")
            if prior_event.user_id != user_id or not cached_response:
                raise HTTPException(status_code=409, detail="Request id was already used")
            return CompleteQuestOut.model_validate(cached_response)

    # Load quest from DB
    quest_stmt = select(Quest).where(Quest.id == quest_id)
    quest_result = await session.exec(quest_stmt)
    quest = quest_result.first()

    if not quest:
        raise HTTPException(status_code=404, detail=f"Quest '{quest_id}' not found")

    if not quest.active:
        raise HTTPException(status_code=400, detail=f"Quest '{quest_id}' is not active")
    if quest.owner_user_id is not None and quest.owner_user_id != user_id:
        raise HTTPException(status_code=404, detail="Quest not found")

    # Check if already completed today
    today_ist = time_manager.today_ist()
    daily_log_stmt = select(DailyLog).where(DailyLog.user_id == user_id, DailyLog.date == today_ist)
    daily_log_result = await session.exec(daily_log_stmt)
    daily_log = daily_log_result.first()

    if daily_log and quest_id in daily_log.quests_done:
        raise HTTPException(status_code=400, detail=f"Quest '{quest_id}' already completed today")

    # Load user profile
    profile_stmt = select(Profile).where(Profile.user_id == user_id)
    profile_result = await session.exec(profile_stmt)
    profile = profile_result.first()

    if not profile:
        # Auto-create profile
        profile = Profile(user_id=user_id)
        session.add(profile)
        await session.commit()
        await session.refresh(profile)

    # Get recent completions for combo calculation
    # TODO: Implement proper event history query
    recent_completions: list[datetime] = []
    daily_completion_dates: list[datetime] = []
    earned_achievements: list[str] = []

    # Build current user state
    current_state = {
        "total_xp": profile.total_xp,
        "coins": profile.coins,
        "level": profile.level,
        "quests_completed": 0,  # TODO: Track this properly
    }

    # Use a deadline far in the future for now (no penalty)
    # TODO: Implement proper deadline tracking per quest instance
    deadline = datetime(2099, 12, 31, tzinfo=IST)

    # Process completion
    result = game_service.complete_quest(
        user_id=0,  # Not used in current implementation
        quest_id=0,  # Not used in current implementation
        quest_xp=quest.xp,
        quest_coins=quest.coins,
        deadline=deadline,
        completion_time=None,  # Defaults to now
        current_user_state=current_state,
        recent_completions=recent_completions,
        daily_completion_dates=daily_completion_dates,
        earned_achievements=earned_achievements,
    )
    # The engine's legacy completion-date input is not populated by this API
    # route. Resolve the durable profile streak against IST dates here.
    if profile.last_active == today_ist:
        result.streak_count = profile.streak_count
    elif profile.last_active == today_ist - timedelta(days=1):
        result.streak_count = profile.streak_count + 1
    else:
        result.streak_count = 1
    if result.streak_count > 1:
        result.message += f" 🔥 Streak: {result.streak_count} days!"
    # Write event
    response_payload = {
        "success": result.success,
        "xp_earned": result.xp_earned,
        "coins_earned": result.coins_earned,
        "new_total_xp": result.new_total_xp,
        "old_level": result.old_level,
        "new_level": result.new_level,
        "leveled_up": result.leveled_up,
        "streak_count": result.streak_count,
        "combo_multiplier": result.combo_multiplier,
        "achievements_unlocked": result.achievements_unlocked,
        "message": result.message,
    }
    event = Event(
        user_id=user_id,
        client_request_id=payload.client_request_id,
        type="quest_complete",
        xp_delta=result.xp_earned,
        coin_delta=result.coins_earned,
        quest_id=quest_id,
        meta={
            "notes": payload.notes,
            "suspicious_patterns": _suspicious_note_flags(payload.notes),
            "streak": result.streak_count,
            "combo_multiplier": result.combo_multiplier,
            "achievements": result.achievements_unlocked,
            "response": response_payload,
        },
    )
    session.add(event)

    # Update profile
    profile.total_xp = result.new_total_xp
    profile.coins += result.coins_earned
    profile.level = result.new_level
    profile.streak_count = result.streak_count
    if result.streak_count > profile.streak_longest:
        profile.streak_longest = result.streak_count
    profile.last_active = today_ist

    # Update/create daily log
    if not daily_log:
        daily_log = DailyLog(
            user_id=user_id,
            date=today_ist,
            xp_earned=result.xp_earned,
            quests_done=[quest_id],
            combos=[],
        )
        session.add(daily_log)
    else:
        daily_log.xp_earned += result.xp_earned
        daily_log.quests_done.append(quest_id)

    # Handle achievement unlocks
    for ach_id in result.achievements_unlocked:
        ach_event = Event(
            user_id=user_id,
            type="achievement",
            xp_delta=100,  # TODO: Get actual achievement reward
            coin_delta=50,
            meta={"achievement_id": ach_id},
        )
        session.add(ach_event)
        profile.total_xp += 100
        profile.coins += 50

    await session.commit()
    await record_award(str(user_id), result.xp_earned)
    for _ach_id in result.achievements_unlocked:
        await record_award(str(user_id), 100)

    return CompleteQuestOut.model_validate(response_payload)


@router.post("/penalties/{quest_id}", response_model=ApplyPenaltyOut)
async def apply_penalty(
    quest_id: str,
    payload: ApplyPenaltyIn,
    user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008 - FastAPI's DI pattern
) -> ApplyPenaltyOut:
    """Apply a penalty for missing a quest deadline.

    Applies the penalty to the authenticated user.
    """
    user_id = user.id
    await check_rate_limit(str(user_id), settings.rate_limit_per_minute)

    # Load quest from DB
    quest_stmt = select(Quest).where(Quest.id == quest_id)
    quest_result = await session.exec(quest_stmt)
    quest = quest_result.first()

    if not quest:
        raise HTTPException(status_code=404, detail=f"Quest '{quest_id}' not found")
    if quest.owner_user_id is not None and quest.owner_user_id != user_id:
        raise HTTPException(status_code=404, detail="Quest not found")

    # Load user profile
    profile_stmt = select(Profile).where(Profile.user_id == user_id)
    profile_result = await session.exec(profile_stmt)
    profile = profile_result.first()

    if not profile:
        raise HTTPException(status_code=404, detail="User profile not found")

    # Use a deadline in the past
    deadline = datetime(2020, 1, 1, tzinfo=IST)
    current_time = time_manager.now

    # Build current user state
    current_state = {
        "total_xp": profile.total_xp,
        "coins": profile.coins,
        "level": profile.level,
        "missed_deadlines": 0,  # TODO: Track this properly
    }

    # Process penalty
    result = game_service.apply_penalty(
        user_id=0,  # Not used in current implementation
        quest_id=0,  # Not used in current implementation
        quest_xp=quest.xp,
        quest_coins=quest.coins,
        deadline=deadline,
        current_time=current_time,
        current_user_state=current_state,
    )

    # Write event
    event = Event(
        user_id=user_id,
        type="penalty",
        xp_delta=-result.xp_lost,
        coin_delta=-result.coins_lost,
        quest_id=quest_id,
        meta={"reason": payload.reason or result.reason},
    )
    session.add(event)

    # Update profile
    profile.total_xp = result.new_total_xp
    profile.coins = max(0, profile.coins - result.coins_lost)
    profile.level = result.new_level

    await session.commit()
    await record_award(str(user_id), -result.xp_lost)

    return ApplyPenaltyOut(
        success=result.success,
        xp_lost=result.xp_lost,
        coins_lost=result.coins_lost,
        new_total_xp=result.new_total_xp,
        old_level=result.old_level,
        new_level=result.new_level,
        level_lost=result.level_lost,
        reason=result.reason,
    )
