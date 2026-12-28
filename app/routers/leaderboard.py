"""Weekly leaderboard API."""

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db import get_session
from app.services.leaderboard import get_leaderboard

router = APIRouter(tags=["leaderboard"])


@router.get("/leaderboard/week")
async def weekly_leaderboard(
    limit: int = Query(default=50, ge=1, le=100),
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> dict[str, Any]:
    return await get_leaderboard(session, limit)
