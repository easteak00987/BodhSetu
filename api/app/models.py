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
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    course: Mapped[Course | None] = relationship()
    job: Mapped["Job"] = relationship(cascade="all, delete-orphan", passive_deletes=True)
    segments: Mapped[list["Segment"]] = relationship(
        order_by="Segment.position", cascade="all, delete-orphan", passive_deletes=True
    )


class Segment(Base):
    """`original_text` can never change: a database trigger refuses it."""

    __tablename__ = "segments"
    __table_args__ = (UniqueConstraint("lecture_id", "position"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    lecture_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lectures.id", ondelete="CASCADE"))
    position: Mapped[int]
    start_ms: Mapped[int]
    end_ms: Mapped[int]
    original_text: Mapped[str]
    language: Mapped[str | None]
    words: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    provider: Mapped[str]
    model: Mapped[str]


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
