import secrets
import uuid
from datetime import datetime

from sqlalchemy import Column
from sqlmodel import Field, SQLModel

from app.models._types import TZ_DATETIME, utcnow


class Invite(SQLModel, table=True):
    """A single-use registration code (Sprint 5: invites gate signup)."""

    __tablename__ = "invites"

    code: str = Field(primary_key=True, default_factory=lambda: secrets.token_urlsafe(8))
    created_by: uuid.UUID = Field(foreign_key="users.id", index=True)
    used_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    expires_at: datetime = Field(sa_column=Column(TZ_DATETIME, nullable=False))
    created_at: datetime = Field(
        default_factory=utcnow, sa_column=Column(TZ_DATETIME, nullable=False)
    )

    @property
    def is_valid(self) -> bool:
        return self.used_by is None and self.expires_at > utcnow()
