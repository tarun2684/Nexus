"""Leaderboard service (Sprint 6).

Read path: Redis sorted set first, SQL fallback, rebuild-on-miss.
Write path: `record_award()` ZINCRBYs the current week's set on every award.

Windowing decision (documented per the action plan): **penalties count.**
The weekly sum includes negative `events.xp_delta` rows — honesty should cost
you a rank, not be silently free. See `docs/adr-002-leaderboard-window.md`.
"""

import uuid as _uuid
from datetime import UTC
from typing import Any

from sqlalchemy import func
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db import redis_client
from app.engine.levels import get_current_level
from app.engine.time import TimeManager
from app.models import Event, Profile, User

time_manager = TimeManager()

LB_PREFIX = "lb:"  # key shape: lb:{iso_week_key}, e.g. lb:2026-W52


def lb_key(week_key: str | None = None) -> str:
    return f"{LB_PREFIX}{week_key or time_manager.week_key_ist()}"


async def record_award(user_id: str, xp_delta: int, when=None) -> None:
    """Add an event's XP delta to the current week's sorted set.

    Called from the completion/penalty write paths *after* commit. Best-effort:
    if Redis is down the SQL fallback still serves correct numbers.
    """
    if xp_delta == 0:
        return
    week_key = time_manager.week_key_ist(when)
    try:
        key = lb_key(week_key)
        # Do not create a partial set: an absent cache must trigger a complete
        # SQL rebuild on the next read.
        if await redis_client.exists(key):
            await redis_client.zincrby(key, xp_delta, str(user_id))
    except Exception:  # noqa: BLE001 - cache is advisory; SQL is the source of truth
        pass


async def _rebuild_from_sql(session: AsyncSession) -> dict[str, int]:
    """Raw weekly sums: {user_id: weekly_xp}. Penalties included (see module doc)."""
    start, end = time_manager.week_bounds_ist()
    stmt = (
        select(Event.user_id, func.sum(Event.xp_delta).label("weekly_xp"))
        .where(Event.ts >= start, Event.ts < end)
        .group_by(Event.user_id)
    )
    result = await session.exec(stmt)
    return {str(row.user_id): int(row.weekly_xp or 0) for row in result}


async def _cache_scores(key: str) -> dict[str, float] | None:
    """Read all scores from the week's sorted set; None on miss/unavailable."""
    try:
        exists = await redis_client.exists(key)
        if not exists:
            return None
        pairs = await redis_client.zrange(key, 0, -1, withscores=True, desc=True)
        if not pairs:
            return None
        return {str(member): float(score) for member, score in pairs}
    except Exception:  # noqa: BLE001 - fall back to SQL
        return None


async def _cache_week(session: AsyncSession, sums: dict[str, int]) -> None:
    """Warm the sorted set with SQL-derived sums, TTL past the week's end."""
    key = lb_key()
    ttl = time_manager.seconds_until_week_end() + 3600  # slack past Monday 00:00 IST
    try:
        pipe = redis_client.pipeline()
        pipe.delete(key)
        if sums:
            pipe.zadd(key, {uid: float(xp) for uid, xp in sums.items()})
        pipe.expire(key, ttl)
        await pipe.execute()
    except Exception:  # noqa: BLE001 - cache warm is best-effort
        pass


async def get_leaderboard(session: AsyncSession, limit: int = 50) -> dict[str, Any]:
    """Weekly leaderboard: rank, display_name, avatar, weekly_xp, streak, level.

    Redis-first; on miss, sums events for the current ISO week (IST boundaries)
    and rebuilds the cache. No reset job needed — keys are week-scoped.
    """
    week_key = time_manager.week_key_ist()
    scores = await _cache_scores(lb_key(week_key))
    source = "redis"
    if scores is None:
        scores = {uid: float(xp) for uid, xp in (await _rebuild_from_sql(session)).items()}
        await _cache_week(session, {uid: int(xp) for uid, xp in scores.items()})
        source = "sql"

    ranked = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]
    user_ids = [uid for uid, _ in ranked]

    users: dict[str, User] = {}
    profiles: dict[str, Profile] = {}
    if user_ids:
        ids = [_uuid.UUID(uid) for uid in user_ids]
        u_result = await session.exec(select(User).where(User.id.in_(ids)))
        for u in u_result:
            users[str(u.id)] = u
        p_result = await session.exec(select(Profile).where(Profile.user_id.in_(ids)))
        for p in p_result:
            profiles[str(p.user_id)] = p

    entries = []
    for rank, (uid, xp) in enumerate(ranked, start=1):
        user = users.get(uid)
        profile = profiles.get(uid)
        total_xp = profile.total_xp if profile else max(0, int(xp))
        level = profile.level if profile else get_current_level(total_xp)[0]
        entries.append(
            {
                "rank": rank,
                "user_id": uid,
                "display_name": user.display_name if user else "Unknown",
                "avatar": user.avatar if user else "steve",
                "weekly_xp": int(xp),
                "streak": profile.streak_count if profile else 0,
                "level": level,
            }
        )

    return {
        "week_key": week_key,
        "source": source,
        "entries": entries,
        "seconds_until_reset": time_manager.seconds_until_week_end(),
        "week_resets_at_utc": time_manager.week_bounds_ist()[1].astimezone(UTC).isoformat(),
    }


async def my_global_rank(session: AsyncSession, user_id) -> int | None:
    """Rank by total XP across all users (used by /me/state). None if no data."""
    stmt = (
        select(Event.user_id, func.sum(Event.xp_delta).label("total"))
        .group_by(Event.user_id)
        .order_by(func.sum(Event.xp_delta).desc())
    )
    result = await session.exec(stmt)
    for rank, row in enumerate(result, start=1):
        if str(row.user_id) == str(user_id):
            return rank
    return None
