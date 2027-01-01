"""Private photo uploads and cursor-paginated social feed."""

import base64
import binascii
import uuid
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import settings
from app.db import get_session
from app.models import Post, User
from app.security import get_current_user
from app.services.storage import delete_object, inspect_object, presign_read, presign_upload

router = APIRouter(tags=["feed"])
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


class UploadUrlIn(BaseModel):
    content_type: str
    size_bytes: int = Field(gt=0, le=settings.max_upload_bytes)


class UploadUrlOut(BaseModel):
    upload_url: str
    photo_path: str
    expires_in: int


class CreatePostIn(BaseModel):
    photo_path: str
    thumb_path: str | None = None
    caption: str = Field(default="", max_length=1000)
    quest_id: str | None = None


class FeedPost(BaseModel):
    id: UUID
    user_id: UUID
    display_name: str
    avatar: str
    photo_url: str
    thumb_url: str | None
    caption: str
    quest_id: str | None
    created_at: datetime


class FeedOut(BaseModel):
    items: list[FeedPost]
    next_cursor: str | None


def _owned_key(path: str, user_id: UUID) -> bool:
    return path.startswith(f"users/{user_id}/") and ".." not in path


@router.post("/posts/upload-url", response_model=UploadUrlOut)
async def upload_url(
    payload: UploadUrlIn,
    user: User = Depends(get_current_user),  # noqa: B008
) -> UploadUrlOut:
    if payload.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, detail="Only JPEG, PNG, and WebP images are supported")
    key = f"users/{user.id}/{uuid.uuid4().hex}"
    return UploadUrlOut(
        upload_url=presign_upload(key, payload.content_type, payload.size_bytes),
        photo_path=key,
        expires_in=settings.presign_upload_ttl,
    )


@router.post("/posts", response_model=FeedPost)
async def create_post(
    payload: CreatePostIn,
    user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> FeedPost:
    if not _owned_key(payload.photo_path, user.id) or (
        payload.thumb_path and not _owned_key(payload.thumb_path, user.id)
    ):
        raise HTTPException(403, detail="Upload path does not belong to this user")
    try:
        metadata = inspect_object(payload.photo_path)
        thumb_metadata = inspect_object(payload.thumb_path) if payload.thumb_path else None
    except Exception as exc:
        raise HTTPException(400, detail="Uploaded image could not be verified") from exc
    if metadata.get("ContentLength", 0) > settings.max_upload_bytes:
        raise HTTPException(413, detail="Image exceeds 5 MB")
    if metadata.get("ContentType") not in ALLOWED_TYPES:
        raise HTTPException(415, detail="Uploaded image type is not allowed")
    if thumb_metadata and (
        thumb_metadata.get("ContentLength", 0) > settings.max_upload_bytes
        or thumb_metadata.get("ContentType") not in ALLOWED_TYPES
    ):
        raise HTTPException(400, detail="Thumbnail could not be verified")
    post = Post(user_id=user.id, **payload.model_dump())
    session.add(post)
    await session.commit()
    await session.refresh(post)
    return await _present(post, session)


async def _present(post: Post, session: AsyncSession) -> FeedPost:
    from app.models import User

    user = await session.get(User, post.user_id)
    return FeedPost(
        id=post.id,
        user_id=post.user_id,
        display_name=user.display_name if user else "Unknown",
        avatar=user.avatar if user else "steve",
        photo_url=presign_read(post.photo_path),
        thumb_url=presign_read(post.thumb_path) if post.thumb_path else None,
        caption=post.caption,
        quest_id=post.quest_id,
        created_at=post.created_at,
    )


@router.get("/feed", response_model=FeedOut)
async def get_feed(
    cursor: str | None = None,
    limit: int = 20,
    _user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> FeedOut:
    limit = min(max(limit, 1), 50)
    stmt = select(Post).order_by(Post.created_at.desc(), Post.id.desc()).limit(limit + 1)
    if cursor:
        try:
            raw_time, raw_id = base64.urlsafe_b64decode(cursor.encode()).decode().split("|", 1)
            cursor_time, cursor_id = datetime.fromisoformat(raw_time), UUID(raw_id)
        except (ValueError, UnicodeDecodeError, binascii.Error) as exc:
            raise HTTPException(400, detail="Invalid feed cursor") from exc
        stmt = stmt.where(
            (Post.created_at < cursor_time)
            | ((Post.created_at == cursor_time) & (Post.id < cursor_id))
        )
    rows = list(await session.exec(stmt))
    has_more = len(rows) > limit
    rows = rows[:limit]
    items = [await _present(post, session) for post in rows]
    next_cursor = None
    if has_more and rows:
        last = rows[-1]
        cursor_value = f"{last.created_at.isoformat()}|{last.id}".encode()
        next_cursor = base64.urlsafe_b64encode(cursor_value).decode()
    return FeedOut(items=items, next_cursor=next_cursor)


@router.delete("/posts/{post_id}", status_code=204)
async def delete_post(
    post_id: UUID,
    user: User = Depends(get_current_user),  # noqa: B008
    session: AsyncSession = Depends(get_session),  # noqa: B008
) -> None:
    post = await session.get(Post, post_id)
    if not post:
        raise HTTPException(404, detail="Post not found")
    if post.user_id != user.id:
        raise HTTPException(403, detail="Only the post owner may delete it")
    for key in (post.photo_path, post.thumb_path):
        if key:
            try:
                delete_object(key)
            except Exception as exc:
                raise HTTPException(503, detail="Photo storage deletion failed") from exc
    await session.delete(post)
    await session.commit()
