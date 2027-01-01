"""Single local account used until Sprint 5 authentication is available."""

from uuid import UUID

from sqlmodel.ext.asyncio.session import AsyncSession

from app.models import Profile, User

DEV_USER_ID = UUID("00000000-0000-0000-0000-000000000001")


async def ensure_dev_user(session: AsyncSession) -> None:
    """Create the local development account and profile when absent."""
    user = await session.get(User, DEV_USER_ID)
    if user is None:
        session.add(
            User(
                id=DEV_USER_ID,
                email="player@nexus.local",
                display_name="Player One",
                avatar="steve",
            )
        )
    profile = await session.get(Profile, DEV_USER_ID)
    if profile is None:
        session.add(Profile(user_id=DEV_USER_ID))
    await session.commit()
