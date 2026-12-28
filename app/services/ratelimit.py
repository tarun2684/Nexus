"""Rate limiting + anti-cheat helpers (Sprint 6).

Redis-backed fixed-window limiter for write endpoints. If Redis is down we
**fail open** — a leaderboard app that refuses to log habits is worse than one
with a temporary gap in throttling; the once-per-day quest guard and the
server-side XP values remain the real integrity boundary.
"""

from collections.abc import Callable, Coroutine

from fastapi import HTTPException, Request

from app.db import redis_client

RATE_LIMIT_PREFIX = "rl:"


async def check_rate_limit(user_id: str, limit_per_minute: int) -> None:
    """Raise 429 if this user exceeded `limit_per_minute` writes in the last minute."""
    key = f"{RATE_LIMIT_PREFIX}{user_id}"
    try:
        pipe = redis_client.pipeline()
        pipe.incr(key)
        pipe.ttl(key)
        count, ttl = await pipe.execute()
        if int(ttl) < 0:
            await redis_client.expire(key, 60)
        if int(count) > limit_per_minute:
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded ({limit_per_minute}/min). Slow down, champ.",
            )
    except HTTPException:
        raise
    except Exception:  # noqa: BLE001 - Redis down → fail open (see module doc)
        return


def make_rate_limit_dependency(
    get_user_id: Callable[[Request], str],
    get_limit: Callable[[], int],
) -> Callable[[Request], Coroutine]:
    """Build an async FastAPI dependency that throttles writes per user.

    `get_user_id` reads the acting user from the request (DEV_USER_ID today,
    JWT subject from Sprint 5) so call sites never change.
    """

    async def _dep(request: Request) -> None:
        await check_rate_limit(get_user_id(request), get_limit())

    return _dep

