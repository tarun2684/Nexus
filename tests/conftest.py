import asyncio
from collections.abc import AsyncGenerator, Iterator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel
from sqlmodel.ext.asyncio.session import AsyncSession

import app.models  # noqa: F401 - populates SQLModel.metadata before create_all
from app.db import get_session
from app.main import app as nexus_app
from app.models import Profile, User
from app.security import create_access_token, hash_password


async def _create_tables(engine: AsyncEngine) -> None:
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)


@pytest.fixture
def test_engine() -> Iterator[AsyncEngine]:
    """A throwaway in-memory SQLite engine with every table created.

    Stands in for Postgres in tests that need a real (async) DB round-trip
    without Docker. `StaticPool` keeps the same in-memory connection alive
    for the fixture's lifetime instead of a fresh, empty DB per connection.
    """
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    asyncio.run(_create_tables(engine))
    yield engine
    asyncio.run(engine.dispose())


@pytest.fixture
async def client(test_engine: AsyncEngine) -> AsyncGenerator[AsyncClient, None]:
    """HTTP client bound to test DB session."""

    async def override_get_session() -> AsyncGenerator[AsyncSession, None]:
        async with AsyncSession(test_engine) as session:
            yield session

    # Override dependency
    nexus_app.dependency_overrides[get_session] = override_get_session

    async with AsyncClient(transport=ASGITransport(app=nexus_app), base_url="http://test") as ac:
        yield ac

    # Clean up overrides
    nexus_app.dependency_overrides.clear()


@pytest.fixture
async def authed_client(
    client: AsyncClient, test_engine: AsyncEngine
) -> AsyncGenerator[AsyncClient, None]:
    """Client with an isolated player account and a valid signed token."""
    user = User(
        email="player@example.test",
        display_name="Test Player",
        avatar="steve",
        password_hash=hash_password("test-password-long"),
    )
    async with AsyncSession(test_engine) as session:
        session.add(user)
        await session.flush()
        session.add(Profile(user_id=user.id))
        await session.commit()
        await session.refresh(user)
    client.headers["Authorization"] = f"Bearer {create_access_token(user.id)}"
    yield client


@pytest.fixture
async def admin_client(
    client: AsyncClient, test_engine: AsyncEngine
) -> AsyncGenerator[AsyncClient, None]:
    """Client authenticated as an administrator for invite-management tests."""
    user = User(
        email="admin@example.test",
        display_name="Test Admin",
        avatar="steve",
        role="admin",
        password_hash=hash_password("test-password-long"),
    )
    async with AsyncSession(test_engine) as session:
        session.add(user)
        await session.flush()
        session.add(Profile(user_id=user.id))
        await session.commit()
        await session.refresh(user)
    client.headers["Authorization"] = f"Bearer {create_access_token(user.id)}"
    yield client
