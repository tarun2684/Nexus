import uuid
from datetime import datetime

from sqlalchemy import Column
from sqlmodel import Field, SQLModel

from app.models._types import TZ_DATETIME, utcnow


class Post(SQLModel, table=True):
    """A photo a user shared to the feed (Sprint 7).

    The bytes live in R2 (`photo_path` / `thumb_path` are object keys); this
    row is the metadata. Deletion is owner-only and removes both objects.
    """

    __tablename__ = "posts"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    photo_path: str
    thumb_path: str | None = Field(default=None)
    caption: str = Field(default="")
    quest_id: str | None = Field(default=None, foreign_key="quests.id")
    created_at: datetime = Field(
        default_factory=utcnow, sa_column=Column(TZ_DATETIME, nullable=False, index=True)
    )
