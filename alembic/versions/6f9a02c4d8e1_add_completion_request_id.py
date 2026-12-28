"""add completion idempotency key

Revision ID: 6f9a02c4d8e1
Revises: 48b814610551
Create Date: 2026-12-28
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "6f9a02c4d8e1"
down_revision: Union[str, Sequence[str], None] = "48b814610551"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("events", sa.Column("client_request_id", sa.Uuid(), nullable=True))
    op.create_index("ix_events_client_request_id", "events", ["client_request_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_events_client_request_id", table_name="events")
    op.drop_column("events", "client_request_id")
