"""Single-use registration invitations."""

import uuid
from datetime import datetime

from sqlalchemy import Column
from sqlmodel import Field, SQLModel

from app.models._types import TZ_DATETIME, utcnow


class Invite(SQLModel, table=True):
    __tablename__ = "invites"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    code: str = Field(unique=True, index=True)
    created_by: uuid.UUID = Field(foreign_key="users.id")
    used_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    expires_at: datetime = Field(sa_column=Column(TZ_DATETIME, nullable=False))
    created_at: datetime = Field(
        default_factory=utcnow, sa_column=Column(TZ_DATETIME, nullable=False)
    )
