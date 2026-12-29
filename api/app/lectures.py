import asyncio
import re
import uuid
from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import AfterValidator, BaseModel
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession
from sqlalchemy.orm import selectinload

from app import captions, media, storage, suggestions
from app.config import settings
from app.corrections import Shown, show
from app.db import Session
from app.llm import get_llm
from app.llm.base import LLMError
from app.models import LOCAL_USER_ID, Course, Job, Lecture, Segment, SegmentRevision
from app.text import normalise

router = APIRouter(prefix="/api")

MEDIA_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".wav": "audio/wav",
}


def current_user() -> uuid.UUID:
    """The one local user until sign-in exists (Phase 5)."""
    return LOCAL_USER_ID


UserId = Annotated[uuid.UUID, Depends(current_user)]


def _title(value: str) -> str:
    value = normalise(value)
    if not 1 <= len(value) <= 200:
        raise ValueError("Use 1 to 200 characters")
    return value


def _course(value: str) -> str:
    value = normalise(value)
    if len(value) > 100:
        raise ValueError("Use at most 100 characters")
    return value


Title = Annotated[str, AfterValidator(_title)]
CourseName = Annotated[str, AfterValidator(_course)]  # empty means no course


class LectureOut(BaseModel):
    id: uuid.UUID
    title: str
    course: str | None
    status: Literal["processing", "ready", "failed"]
    stage: str
    progress: float
    error: str | None
    duration_ms: int | None
    has_video: bool
    has_media: bool
    demo: bool
    created_at: datetime


class SegmentOut(BaseModel):
    id: uuid.UUID
    start_ms: int
    end_ms: int
    text: str
    unsure: list[int]  # positions of unsure words in the text
    corrected: bool
    suggestion: str | None


class RevisionOut(BaseModel):
    text: str
    kind: Literal["suggested", "confirmed"]
    made_by: Literal["student", "classmate", "teacher", "ai"]
    created_at: datetime
    undone: bool


class History(BaseModel):
    original_text: str
    revisions: list[RevisionOut]


def _line(value: str) -> str:
    value = normalise(value)
    if not 1 <= len(value) <= 2000:
        raise ValueError("Use 1 to 2000 characters")
    return value


class LineEdit(BaseModel):
    text: Annotated[str, AfterValidator(_line)]


class CueOut(BaseModel):
    segment: int
    start_ms: int
    end_ms: int
    lines: list[str]


class LectureDetail(LectureOut):
    provider: str | None
    model: str | None
    has_confidence: bool  # False: the speech service gave no scores, so nothing can look unsure
    can_suggest: bool
    segments: list[SegmentOut]
    cues: list[CueOut]


class LectureEdit(BaseModel):
    title: Title | None = None
    course: CourseName | None = None


def _summary(lecture: Lecture) -> LectureOut:
    return LectureOut(
        id=lecture.id,
        title=lecture.title,
        course=lecture.course.name if lecture.course else None,
        status=lecture.status,  # type: ignore[arg-type]
        stage=lecture.job.stage,
        progress=lecture.job.progress,
        error=lecture.job.error,
        duration_ms=lecture.duration_ms,
        has_video=lecture.has_video,
        has_media=lecture.media_file is not None,
        demo=lecture.provider == "fake",
        created_at=lecture.created_at,
    )


def find_lecture(db: DbSession, user_id: uuid.UUID, lecture_id: uuid.UUID) -> Lecture:
    lecture = db.scalar(select(Lecture).where(Lecture.id == lecture_id, Lecture.user_id == user_id))
    if lecture is None:
        raise HTTPException(404, "This lecture does not exist.")
    return lecture


def find_segment(lecture: Lecture, segment_id: uuid.UUID) -> Segment:
    for segment in lecture.segments:
        if segment.id == segment_id:
            return segment
    raise HTTPException(404, "This line is no longer in the transcript. Reload the page.")


def confirm(db: DbSession, segment: Segment, text: str, made_by: str) -> None:
    """The only way to correct a line. The original text is never touched."""
    if len(segment.revisions) >= 100:  # a shared link must not be able to fill the database
        raise HTTPException(409, "This line was already changed 100 times.")
    db.add(
        SegmentRevision(
            user_id=segment.user_id,
            segment_id=segment.id,
            text=text,
            kind="confirmed",
            made_by=made_by,
        )
    )


def transcript_out(lecture: Lecture) -> tuple[list[SegmentOut], list[CueOut]]:
    shown: list[Shown] = [show(segment) for segment in lecture.segments]
    segments = [
        SegmentOut(id=s.id, **vars(line)) for s, line in zip(lecture.segments, shown, strict=True)
    ]
    return segments, [CueOut(**vars(cue)) for cue in captions.build_cues(shown)]


def has_confidence(lecture: Lecture) -> bool:
    return any(word["confidence"] is not None for s in lecture.segments for word in s.words)


def media_response(lecture: Lecture) -> FileResponse:
    if lecture.media_file is None:
        raise HTTPException(404, "The video was not kept.")
    path = storage.lecture_dir(lecture.id) / lecture.media_file
    if path.suffix not in MEDIA_TYPES or not path.exists():
        raise HTTPException(404, "The video is not ready.")
    return FileResponse(path, media_type=MEDIA_TYPES[path.suffix])


def get_course(db: DbSession, user_id: uuid.UUID, name: str) -> Course | None:
    if not name:
        return None
    course = db.scalar(select(Course).where(Course.user_id == user_id, Course.name == name))
    if course is None:
        course = Course(user_id=user_id, name=name)
        db.add(course)
    return course


@router.get("/lectures")
def list_lectures(user_id: UserId) -> list[LectureOut]:
    with Session() as db:
        lectures = db.scalars(
            select(Lecture)
            .where(Lecture.user_id == user_id)
            .options(selectinload(Lecture.course), selectinload(Lecture.job))
            .order_by(Lecture.created_at.desc())
        )
        return [_summary(lecture) for lecture in lectures]


@router.post("/lectures", status_code=201)
async def upload_lecture(
    request: Request,
    user_id: UserId,
    title: Annotated[Title, Query()],
    course: Annotated[CourseName, Query()] = "",
    keep_media: bool = True,
) -> LectureOut:
    """The file is the raw request body, written straight to disk so its size never matters."""
    limit = settings.max_upload_mb * 1024 * 1024
    too_big = HTTPException(413, f"This file is larger than {settings.max_upload_mb} MB.")
    if int(request.headers.get("content-length") or 0) > limit:
        raise too_big
    path = storage.incoming_dir() / str(uuid.uuid4())
    try:
        size = 0
        try:
            with path.open("wb") as out:
                async for chunk in request.stream():
                    size += len(chunk)
                    if size > limit:
                        raise too_big
                    out.write(chunk)
        except OSError as error:
            raise HTTPException(
                507, "The file could not be saved. The disk may be full."
            ) from error
        if not size:
            raise HTTPException(422, "This file is empty.")

        def save() -> LectureOut:
            info = media.probe(path)
            minutes = settings.max_lecture_minutes
            if (info.duration_ms or 0) > minutes * 60_000:
                raise media.MediaError(f"This lecture is longer than {minutes} minutes.")
            with Session.begin() as db:
                lecture = Lecture(
                    id=uuid.uuid4(),
                    user_id=user_id,
                    course=get_course(db, user_id, course),
                    title=title,
                    status="processing",
                    duration_ms=info.duration_ms,
                    has_video=info.video is not None,
                    media_file="source" + (info.suffix or ".original"),
                    keep_media=keep_media,
                    job=Job(user_id=user_id, stage="waiting", progress=0),
                )
                db.add(lecture)
                db.flush()
                folder = storage.lecture_dir(lecture.id)
                folder.mkdir(parents=True)
                path.rename(folder / str(lecture.media_file))
                return _summary(lecture)

        try:
            return await run_in_threadpool(save)
        except media.MediaError as error:
            raise HTTPException(422, str(error)) from error
    finally:
        path.unlink(missing_ok=True)


@router.get("/lectures/{lecture_id}")
def get_lecture(lecture_id: uuid.UUID, user_id: UserId) -> LectureDetail:
    with Session() as db:
        lecture = find_lecture(db, user_id, lecture_id)
        segments, cues = transcript_out(lecture)
        spellings = lecture.course and any(t.other_spellings for t in lecture.course.terms)
        return LectureDetail(
            **_summary(lecture).model_dump(),
            provider=lecture.provider,
            model=lecture.model,
            has_confidence=has_confidence(lecture),
            can_suggest=bool((get_llm() or spellings) and suggestions.waiting(lecture)),
            segments=segments,
            cues=cues,
        )


@router.patch("/lectures/{lecture_id}")
def edit_lecture(lecture_id: uuid.UUID, edit: LectureEdit, user_id: UserId) -> LectureOut:
    with Session.begin() as db:
        lecture = find_lecture(db, user_id, lecture_id)
        if edit.title is not None:
            lecture.title = edit.title
        if edit.course is not None:
            lecture.course = get_course(db, user_id, edit.course)
        return _summary(lecture)


@router.delete("/lectures/{lecture_id}", status_code=204)
def delete_lecture(lecture_id: uuid.UUID, user_id: UserId) -> None:
    with Session.begin() as db:
        db.delete(find_lecture(db, user_id, lecture_id))
    storage.remove_lecture_files(lecture_id)


@router.post("/lectures/{lecture_id}/retry")
def retry_lecture(lecture_id: uuid.UUID, user_id: UserId) -> LectureOut:
    with Session.begin() as db:
        lecture = find_lecture(db, user_id, lecture_id)
        job = db.scalars(select(Job).where(Job.lecture_id == lecture.id).with_for_update()).one()
        if job.status != "failed":
            raise HTTPException(409, "This lecture is not waiting for a retry.")
        return _queue(lecture, job)


@router.post("/lectures/{lecture_id}/again")
def transcribe_again(lecture_id: uuid.UUID, user_id: UserId) -> LectureOut:
    """Makes a new version of the transcript, for example after adding course words."""
    with Session.begin() as db:
        lecture = find_lecture(db, user_id, lecture_id)
        job = db.scalars(select(Job).where(Job.lecture_id == lecture.id).with_for_update()).one()
        if job.status not in ("done", "failed"):
            raise HTTPException(409, "Captions are already being made.")
        if lecture.media_file is None:
            raise HTTPException(409, "The recording was not kept, so it cannot be used again.")
        return _queue(lecture, job)


def _queue(lecture: Lecture, job: Job) -> LectureOut:
    job.status, job.stage, job.progress = "queued", "waiting", 0
    job.attempts, job.error = 0, None
    lecture.status = "processing"
    return _summary(lecture)


@router.post("/lectures/{lecture_id}/segments/{segment_id}/text", status_code=204)
def correct_line(
    lecture_id: uuid.UUID, segment_id: uuid.UUID, edit: LineEdit, user_id: UserId
) -> None:
    """Correct a line, accept a suggestion, or send the same text to say that it is right."""
    with Session.begin() as db:
        segment = find_segment(find_lecture(db, user_id, lecture_id), segment_id)
        confirm(db, segment, edit.text, "student")


@router.post("/lectures/{lecture_id}/segments/{segment_id}/undo", status_code=204)
def undo_line(lecture_id: uuid.UUID, segment_id: uuid.UUID, user_id: UserId) -> None:
    """Take back the last correction, or turn down a suggestion. It stays in the history."""
    with Session.begin() as db:
        segment = find_segment(find_lecture(db, user_id, lecture_id), segment_id)
        active = [r for r in segment.revisions if r.undone_at is None]
        if not active:
            raise HTTPException(409, "There is nothing to undo.")
        active[-1].undone_at = func.now()


@router.get("/lectures/{lecture_id}/segments/{segment_id}/history")
def line_history(lecture_id: uuid.UUID, segment_id: uuid.UUID, user_id: UserId) -> History:
    with Session() as db:
        segment = find_segment(find_lecture(db, user_id, lecture_id), segment_id)
        return History(
            original_text=segment.original_text,
            revisions=[
                RevisionOut(
                    text=r.text,
                    kind=r.kind,  # type: ignore[arg-type]
                    made_by=r.made_by,  # type: ignore[arg-type]
                    created_at=r.created_at,
                    undone=r.undone_at is not None,
                )
                for r in segment.revisions
            ],
        )


@router.post("/lectures/{lecture_id}/suggestions")
def suggest(lecture_id: uuid.UUID, user_id: UserId) -> int:
    """Ask for corrections of unsure words. Returns how many were found; none is applied."""
    try:
        with Session.begin() as db:
            lecture = find_lecture(db, user_id, lecture_id)
            found = asyncio.run(suggestions.find(lecture, get_llm()))
            db.add_all(suggestions.as_revision(lecture, i, text) for i, text in found.items())
        return len(found)
    except LLMError as error:
        raise HTTPException(502, str(error)) from error
    except IntegrityError as error:
        raise HTTPException(404, "This lecture was deleted.") from error


@router.get("/lectures/{lecture_id}/media")
def lecture_media(lecture_id: uuid.UUID, user_id: UserId) -> FileResponse:
    with Session() as db:
        return media_response(find_lecture(db, user_id, lecture_id))


@router.get("/lectures/{lecture_id}/captions.{kind}")
def lecture_captions(
    lecture_id: uuid.UUID, kind: Literal["srt", "vtt"], user_id: UserId
) -> Response:
    with Session() as db:
        lecture = find_lecture(db, user_id, lecture_id)
        cues = captions.build_cues([show(segment) for segment in lecture.segments])
    if not cues:
        raise HTTPException(404, "This lecture has no captions yet.")
    text = captions.to_srt(cues) if kind == "srt" else captions.to_vtt(cues)
    name = quote(re.sub(r'[\\/:*?"<>|]', " ", lecture.title) + "." + kind)
    return Response(
        text,
        media_type="application/x-subrip" if kind == "srt" else "text/vtt",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{name}"},
    )
