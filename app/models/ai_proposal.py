"""Per-player sidekick quest proposals awaiting acceptance."""

import uuid
from datetime import datetime

from sqlalchemy import Column
from sqlmodel import Field, SQLModel

from app.models._types import TZ_DATETIME, utcnow


class AIProposal(SQLModel, table=True):
    __tablename__ = "ai_proposals"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    quest_id: str = Field(foreign_key="quests.id", unique=True)
    rationale: str
    difficulty: str
    xp: int
    coins: int
    created_at: datetime = Field(
        default_factory=utcnow, sa_column=Column(TZ_DATETIME, nullable=False)
    )
