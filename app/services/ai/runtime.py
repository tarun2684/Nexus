"""AI request accounting, budget limits, and strict structured-output parsing."""

from datetime import UTC, datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import BaseModel, ValidationError
from sqlalchemy import func
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import settings
from app.models import AICall
from app.services.ai.base import AIProvider, get_ai_provider

IST = ZoneInfo("Asia/Kolkata")


def _month_start_utc() -> datetime:
    local = datetime.now(IST).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return local.astimezone(UTC)


def _today_start_utc() -> datetime:
    local = datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    return local.astimezone(UTC)


async def _check_limits(session: AsyncSession, user_id: UUID) -> None:
    count = await session.exec(
        select(func.count(AICall.id)).where(
            AICall.user_id == user_id,
            AICall.ts >= _today_start_utc(),
        )
    )
    if int(count.one()) >= settings.ai_daily_call_limit:
        raise HTTPException(
            status_code=429, detail="The sidekick needs a rest. Try again tomorrow."
        )
    total = await session.exec(
        select(func.coalesce(func.sum(AICall.cost_estimate), 0.0)).where(
            AICall.ts >= _month_start_utc()
        )
    )
    if float(total.one()) >= settings.ai_monthly_budget_usd:
        raise HTTPException(status_code=503, detail="The sidekick is resting for this month.")


async def _record_call(
    session: AsyncSession,
    user_id: UUID,
    feature: str,
    tokens_in: int = 0,
    tokens_out: int = 0,
    response_text: str | None = None,
) -> None:
    cost = (
        tokens_in * settings.ai_input_cost_per_1k / 1000
        + tokens_out * settings.ai_output_cost_per_1k / 1000
    )
    session.add(
        AICall(
            user_id=user_id,
            feature=feature,
            tokens_in=tokens_in,
            tokens_out=tokens_out,
            cost_estimate=cost,
            response_text=response_text,
        )
    )
    await session.commit()


async def run_json[ModelT: BaseModel](
    *,
    session: AsyncSession,
    user_id: UUID,
    feature: str,
    schema: type[ModelT],
    system_prompt: str,
    user_data: dict,
    provider: AIProvider | None = None,
) -> ModelT:
    """Run a capped provider call, record it, and retry schema validation once."""
    await _check_limits(session, user_id)
    configured_provider = provider or get_ai_provider()
    validation_hint = ""
    for _ in range(2):
        data = dict(user_data)
        if validation_hint:
            data["format_correction"] = validation_hint
        try:
            result = await configured_provider.complete_json(
                system_prompt + " Return only one JSON object matching the requested schema.",
                data,
                max_tokens=500,
            )
        except Exception as exc:
            await _record_call(session, user_id, feature)
            raise HTTPException(
                status_code=503,
                detail="The sidekick is resting. Your game progress is still available.",
            ) from exc
        await _record_call(
            session,
            user_id,
            feature,
            result.tokens_in,
            result.tokens_out,
            result.text if feature == "weekly_review" else None,
        )
        try:
            return schema.model_validate_json(result.text)
        except (ValidationError, ValueError):
            validation_hint = "Previous JSON did not match the schema. Return valid JSON only."
    raise HTTPException(
        status_code=503,
        detail="The sidekick could not prepare a safe suggestion. Try again later.",
    )
