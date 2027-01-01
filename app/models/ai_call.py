"""Audit and budget ledger for AI Sidekick provider requests."""

import uuid
from datetime import datetime

from sqlalchemy import Column, Float
from sqlmodel import Field, SQLModel

from app.models._types import TZ_DATETIME, utcnow


class AICall(SQLModel, table=True):
    __tablename__ = "ai_calls"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    ts: datetime = Field(default_factory=utcnow, sa_column=Column(TZ_DATETIME, nullable=False))
    feature: str
    tokens_in: int = Field(default=0)
    tokens_out: int = Field(default=0)
    cost_estimate: float = Field(default=0.0, sa_column=Column(Float, nullable=False))
    response_text: str | None = Field(default=None)
