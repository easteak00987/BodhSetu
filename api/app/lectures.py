import re
import uuid
from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import AfterValidator, BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession
from sqlalchemy.orm import selectinload

from app import captions, media, storage
from app.config import settings
from app.db import Session
from app.models import LOCAL_USER_ID, Course, Job, Lecture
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


class CueOut(BaseModel):
    segment: int
    start_ms: int
    end_ms: int
    lines: list[str]


class LectureDetail(LectureOut):
    provider: str | None
    model: str | None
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


def _find(db: DbSession, user_id: uuid.UUID, lecture_id: uuid.UUID) -> Lecture:
    lecture = db.scalar(select(Lecture).where(Lecture.id == lecture_id, Lecture.user_id == user_id))
    if lecture is None:
        raise HTTPException(404, "This lecture does not exist.")
    return lecture


def _get_course(db: DbSession, user_id: uuid.UUID, name: str) -> Course | None:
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
                    course=_get_course(db, user_id, course),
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
        lecture = _find(db, user_id, lecture_id)
        return LectureDetail(
            **_summary(lecture).model_dump(),
            provider=lecture.provider,
            model=lecture.model,
            segments=[
                SegmentOut(id=s.id, start_ms=s.start_ms, end_ms=s.end_ms, text=s.original_text)
                for s in lecture.segments
            ],
            cues=[CueOut(**vars(cue)) for cue in captions.build_cues(lecture.segments)],
        )


@router.patch("/lectures/{lecture_id}")
def edit_lecture(lecture_id: uuid.UUID, edit: LectureEdit, user_id: UserId) -> LectureOut:
    with Session.begin() as db:
        lecture = _find(db, user_id, lecture_id)
        if edit.title is not None:
            lecture.title = edit.title
        if edit.course is not None:
            lecture.course = _get_course(db, user_id, edit.course)
        return _summary(lecture)


@router.delete("/lectures/{lecture_id}", status_code=204)
def delete_lecture(lecture_id: uuid.UUID, user_id: UserId) -> None:
    with Session.begin() as db:
        db.delete(_find(db, user_id, lecture_id))
    storage.remove_lecture_files(lecture_id)


@router.post("/lectures/{lecture_id}/retry")
def retry_lecture(lecture_id: uuid.UUID, user_id: UserId) -> LectureOut:
    with Session.begin() as db:
        lecture = _find(db, user_id, lecture_id)
        job = db.scalars(select(Job).where(Job.lecture_id == lecture.id).with_for_update()).one()
        if job.status != "failed":
            raise HTTPException(409, "This lecture is not waiting for a retry.")
        job.status, job.stage, job.progress = "queued", "waiting", 0
        job.attempts, job.error = 0, None
        lecture.status = "processing"
        return _summary(lecture)


@router.get("/lectures/{lecture_id}/media")
def lecture_media(lecture_id: uuid.UUID, user_id: UserId) -> FileResponse:
    with Session() as db:
        lecture = _find(db, user_id, lecture_id)
    if lecture.media_file is None:
        raise HTTPException(404, "The video was not kept.")
    path = storage.lecture_dir(lecture_id) / lecture.media_file
    if path.suffix not in MEDIA_TYPES or not path.exists():
        raise HTTPException(404, "The video is not ready.")
    return FileResponse(path, media_type=MEDIA_TYPES[path.suffix])


@router.get("/lectures/{lecture_id}/captions.{kind}")
def lecture_captions(
    lecture_id: uuid.UUID, kind: Literal["srt", "vtt"], user_id: UserId
) -> Response:
    with Session() as db:
        lecture = _find(db, user_id, lecture_id)
        cues = captions.build_cues(lecture.segments)
    if not cues:
        raise HTTPException(404, "This lecture has no captions yet.")
    text = captions.to_srt(cues) if kind == "srt" else captions.to_vtt(cues)
    name = quote(re.sub(r'[\\/:*?"<>|]', " ", lecture.title) + "." + kind)
    return Response(
        text,
        media_type="application/x-subrip" if kind == "srt" else "text/vtt",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{name}"},
    )
