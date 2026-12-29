import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

# Used until sign-in exists (Phase 5). The first migration creates this user.
LOCAL_USER_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str | None] = mapped_column(unique=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Course(Base):
    __tablename__ = "courses"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str]

    terms: Mapped[list["GlossaryTerm"]] = relationship(
        order_by="GlossaryTerm.term", cascade="all, delete-orphan", passive_deletes=True
    )


class GlossaryTerm(Base):
    """A word the teacher uses in this course. Sent to the speech service as a hint."""

    __tablename__ = "glossary_terms"
    __table_args__ = (UniqueConstraint("course_id", "term"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    course_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"))
    term: Mapped[str]
    other_spellings: Mapped[list[str]] = mapped_column(JSON, default=list)
    source: Mapped[str] = mapped_column(default="student")  # student | slides
    created_at: Mapped[datetime] = mapped_column(server_default=func.clock_timestamp())


class Lecture(Base):
    __tablename__ = "lectures"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    course_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("courses.id", ondelete="SET NULL")
    )
    title: Mapped[str]
    source_type: Mapped[str] = mapped_column(default="upload")
    status: Mapped[str] = mapped_column(default="processing")  # processing | ready | failed
    duration_ms: Mapped[int | None]
    has_video: Mapped[bool]
    media_file: Mapped[str | None]  # file name inside storage/media/<lecture id>/
    keep_media: Mapped[bool]
    provider: Mapped[str | None]
    model: Mapped[str | None]
    billed_seconds: Mapped[float | None]
    version: Mapped[int] = mapped_column(default=0)  # of the transcript shown; 0: none yet
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    course: Mapped[Course | None] = relationship()
    job: Mapped["Job"] = relationship(cascade="all, delete-orphan", passive_deletes=True)
    segments: Mapped[list["Segment"]] = relationship(
        primaryjoin="and_(Segment.lecture_id == Lecture.id, Segment.version == Lecture.version)",
        order_by="Segment.position",
        viewonly=True,
    )


class Segment(Base):
    """`original_text` can never change: a database trigger refuses it."""

    __tablename__ = "segments"
    __table_args__ = (UniqueConstraint("lecture_id", "version", "position"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    lecture_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lectures.id", ondelete="CASCADE"))
    version: Mapped[int] = mapped_column(default=1)
    position: Mapped[int]
    start_ms: Mapped[int]
    end_ms: Mapped[int]
    original_text: Mapped[str]
    language: Mapped[str | None]
    words: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    provider: Mapped[str]
    model: Mapped[str]

    revisions: Mapped[list["SegmentRevision"]] = relationship(
        order_by="SegmentRevision.created_at",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )


class SegmentRevision(Base):
    __tablename__ = "segment_revisions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    segment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("segments.id", ondelete="CASCADE"), index=True
    )
    text: Mapped[str]
    kind: Mapped[str]  # suggested | confirmed
    made_by: Mapped[str]  # student | classmate | teacher | ai
    created_at: Mapped[datetime] = mapped_column(server_default=func.clock_timestamp())
    undone_at: Mapped[datetime | None]  # undone by the student, or a suggestion turned down


class ReviewLink(Base):
    """Lets one classmate or teacher read and correct one lecture, for a while."""

    __tablename__ = "review_links"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    lecture_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("lectures.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(unique=True)  # the token itself is never stored
    role: Mapped[str]  # classmate | teacher
    created_at: Mapped[datetime] = mapped_column(server_default=func.clock_timestamp())
    expires_at: Mapped[datetime]
    cancelled_at: Mapped[datetime | None]


class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    lecture_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("lectures.id", ondelete="CASCADE"), unique=True
    )
    type: Mapped[str] = mapped_column(default="transcribe")
    status: Mapped[str] = mapped_column(default="queued", index=True)  # queued|running|done|failed
    attempts: Mapped[int] = mapped_column(default=0)
    stage: Mapped[str] = mapped_column(default="waiting")  # waiting | preparing | transcribing
    progress: Mapped[float] = mapped_column(default=0)  # 0 to 1 within the stage
    error: Mapped[str | None]
    heartbeat_at: Mapped[datetime | None]
