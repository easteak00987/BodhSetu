"""course words, corrections, review links, transcript versions

Revision ID: 0002
Revises: 0001
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _common() -> list[sa.Column]:  # type: ignore[type-arg]
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("clock_timestamp()"),
            nullable=False,
        ),
    ]


def upgrade() -> None:
    op.create_table(
        "glossary_terms",
        *_common(),
        sa.Column(
            "course_id", sa.Uuid(), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("term", sa.String(), nullable=False),
        sa.Column("other_spellings", sa.JSON(), nullable=False),
        sa.Column("source", sa.String(), nullable=False),
        sa.UniqueConstraint("course_id", "term"),
    )
    op.create_table(
        "segment_revisions",
        *_common(),
        sa.Column(
            "segment_id",
            sa.Uuid(),
            sa.ForeignKey("segments.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("text", sa.String(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("made_by", sa.String(), nullable=False),
        sa.Column("undone_at", sa.DateTime(timezone=True)),
    )
    op.create_table(
        "review_links",
        *_common(),
        sa.Column(
            "lecture_id",
            sa.Uuid(),
            sa.ForeignKey("lectures.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("token_hash", sa.String(), nullable=False, unique=True),
        sa.Column("role", sa.String(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("cancelled_at", sa.DateTime(timezone=True)),
    )
    # The first transcript is version 1. "Transcribe again" adds the next one and keeps the old.
    op.add_column(
        "lectures", sa.Column("version", sa.Integer(), server_default="0", nullable=False)
    )
    op.execute("UPDATE lectures SET version = 1 WHERE provider IS NOT NULL")
    op.add_column(
        "segments", sa.Column("version", sa.Integer(), server_default="1", nullable=False)
    )
    op.drop_constraint("segments_lecture_id_position_key", "segments")
    op.create_unique_constraint(
        "segments_lecture_id_version_position_key",
        "segments",
        ["lecture_id", "version", "position"],
    )


def downgrade() -> None:
    op.execute(
        "DELETE FROM segments USING lectures "
        "WHERE segments.lecture_id = lectures.id AND segments.version <> lectures.version"
    )
    op.drop_constraint("segments_lecture_id_version_position_key", "segments")
    op.create_unique_constraint(
        "segments_lecture_id_position_key", "segments", ["lecture_id", "position"]
    )
    op.drop_column("segments", "version")
    op.drop_column("lectures", "version")
    op.drop_table("review_links")
    op.drop_table("segment_revisions")
    op.drop_table("glossary_terms")
