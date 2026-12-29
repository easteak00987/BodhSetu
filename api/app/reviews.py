"""Review links: a classmate or teacher reads one lecture and confirms or corrects its lines."""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app.db import Session
from app.lectures import (
    CueOut,
    LineEdit,
    SegmentOut,
    UserId,
    confirm,
    find_lecture,
    find_segment,
    has_confidence,
    media_response,
    transcript_out,
)
from app.models import Lecture, ReviewLink

router = APIRouter(prefix="/api")

Role = Literal["classmate", "teacher"]


class LinkIn(BaseModel):
    role: Role
    days: Literal[1, 7, 30] = 7


class LinkOut(BaseModel):
    id: uuid.UUID
    role: Role
    expires_at: datetime


class NewLink(LinkOut):
    token: str  # shown once: only its hash is stored


class ReviewOut(BaseModel):
    title: str
    course: str | None
    role: Role
    expires_at: datetime
    has_video: bool
    has_media: bool
    demo: bool
    has_confidence: bool
    segments: list[SegmentOut]
    cues: list[CueOut]


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _open(db: DbSession, token: str) -> tuple[ReviewLink, Lecture]:
    link = db.scalar(
        select(ReviewLink).where(
            ReviewLink.token_hash == _hash(token),
            ReviewLink.cancelled_at.is_(None),
            ReviewLink.expires_at > func.now(),
        )
    )
    if link is None:
        raise HTTPException(404, "This review link has ended. Ask the student for a new one.")
    return link, db.get_one(Lecture, link.lecture_id)


@router.post("/lectures/{lecture_id}/links", status_code=201)
def make_link(lecture_id: uuid.UUID, new: LinkIn, user_id: UserId) -> NewLink:
    token = secrets.token_urlsafe(32)
    link = ReviewLink(
        id=uuid.uuid4(),
        user_id=user_id,
        lecture_id=lecture_id,
        token_hash=_hash(token),
        role=new.role,
        expires_at=datetime.now(UTC) + timedelta(days=new.days),
    )
    with Session.begin() as db:
        find_lecture(db, user_id, lecture_id)
        db.add(link)
        return NewLink(id=link.id, role=new.role, expires_at=link.expires_at, token=token)


@router.get("/lectures/{lecture_id}/links")
def list_links(lecture_id: uuid.UUID, user_id: UserId) -> list[LinkOut]:
    """Only links that still work."""
    with Session() as db:
        find_lecture(db, user_id, lecture_id)
        links = db.scalars(
            select(ReviewLink)
            .where(
                ReviewLink.lecture_id == lecture_id,
                ReviewLink.cancelled_at.is_(None),
                ReviewLink.expires_at > func.now(),
            )
            .order_by(ReviewLink.created_at)
        )
        return [
            LinkOut(id=x.id, role=x.role, expires_at=x.expires_at)  # type: ignore[arg-type]
            for x in links
        ]


@router.delete("/lectures/{lecture_id}/links/{link_id}", status_code=204)
def cancel_link(lecture_id: uuid.UUID, link_id: uuid.UUID, user_id: UserId) -> None:
    with Session.begin() as db:
        find_lecture(db, user_id, lecture_id)
        link = db.get(ReviewLink, link_id)
        if link is None or link.lecture_id != lecture_id:
            raise HTTPException(404, "This link does not exist.")
        link.cancelled_at = datetime.now(UTC)


@router.get("/review/{token}")
def open_review(token: str) -> ReviewOut:
    with Session() as db:
        link, lecture = _open(db, token)
        segments, cues = transcript_out(lecture)
        return ReviewOut(
            title=lecture.title,
            course=lecture.course.name if lecture.course else None,
            role=link.role,  # type: ignore[arg-type]
            expires_at=link.expires_at,
            has_video=lecture.has_video,
            has_media=lecture.media_file is not None,
            demo=lecture.provider == "fake",
            has_confidence=has_confidence(lecture),
            segments=segments,
            cues=cues,
        )


@router.get("/review/{token}/media")
def review_media(token: str) -> FileResponse:
    with Session() as db:
        return media_response(_open(db, token)[1])


@router.post("/review/{token}/segments/{segment_id}/text", status_code=204)
def review_line(token: str, segment_id: uuid.UUID, edit: LineEdit) -> None:
    with Session.begin() as db:
        link, lecture = _open(db, token)
        confirm(db, find_segment(lecture, segment_id), edit.text, link.role)
