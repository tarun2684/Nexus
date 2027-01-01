"""Add configurable AI call ledger, proposals, and per-user quests."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.models._types import TZ_DATETIME

revision: str = "a442bd27e0fb"
down_revision: str | Sequence[str] | None = "831bf6a5c2d1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("quests") as batch_op:
        batch_op.add_column(sa.Column("owner_user_id", sa.Uuid(), nullable=True))
        batch_op.create_index("ix_quests_owner_user_id", ["owner_user_id"], unique=False)
        batch_op.create_foreign_key(
            "fk_quests_owner_user_id_users", "users", ["owner_user_id"], ["id"]
        )
    op.create_table(
        "ai_calls",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("ts", TZ_DATETIME, nullable=False),
        sa.Column("feature", sa.String(), nullable=False),
        sa.Column("tokens_in", sa.Integer(), nullable=False),
        sa.Column("tokens_out", sa.Integer(), nullable=False),
        sa.Column("cost_estimate", sa.Float(), nullable=False),
        sa.Column("response_text", sa.String(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_ai_calls_user_id", "ai_calls", ["user_id"], unique=False)
    op.create_table(
        "ai_proposals",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("quest_id", sa.String(), nullable=False),
        sa.Column("rationale", sa.String(), nullable=False),
        sa.Column("difficulty", sa.String(), nullable=False),
        sa.Column("xp", sa.Integer(), nullable=False),
        sa.Column("coins", sa.Integer(), nullable=False),
        sa.Column("created_at", TZ_DATETIME, nullable=False),
        sa.ForeignKeyConstraint(["quest_id"], ["quests.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("quest_id"),
    )
    op.create_index("ix_ai_proposals_user_id", "ai_proposals", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_ai_proposals_user_id", table_name="ai_proposals")
    op.drop_table("ai_proposals")
    op.drop_index("ix_ai_calls_user_id", table_name="ai_calls")
    op.drop_table("ai_calls")
    with op.batch_alter_table("quests") as batch_op:
        batch_op.drop_constraint("fk_quests_owner_user_id_users", type_="foreignkey")
        batch_op.drop_index("ix_quests_owner_user_id")
        batch_op.drop_column("owner_user_id")
