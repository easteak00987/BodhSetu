"""Background work: python -m app.worker"""

import asyncio
import logging
import threading
import time
import uuid
import wave
from datetime import timedelta
from pathlib import Path

from sqlalchemy import and_, func, or_, select, update

from app import media, storage
from app.config import settings
from app.corrections import carry_over
from app.db import Session
from app.models import Job, Lecture, Segment
from app.speech import get_provider
from app.speech.base import SpeechError, SpeechOptions, Transcript

log = logging.getLogger("worker")

HEARTBEAT_SECONDS = 10
LOST_AFTER = timedelta(seconds=60)
MAX_ATTEMPTS = 3


class JobGone(Exception):
    """The lecture was deleted, or another worker took the job."""


class Claim:
    """One attempt at one job. Every write checks that the attempt is still ours."""

    def __init__(self, job: Job) -> None:
        self.job_id, self.attempt, self.lecture_id = job.id, job.attempts, job.lecture_id
        self._last_write = 0.0
        self._stop = threading.Event()

    def _mine(self) -> list[object]:
        return [Job.id == self.job_id, Job.attempts == self.attempt, Job.status == "running"]

    def progress(self, stage: str, value: float) -> None:
        if value not in (0, 1) and time.monotonic() - self._last_write < 0.5:
            return
        self._last_write = time.monotonic()
        with Session.begin() as db:
            changed = db.execute(
                update(Job)
                .where(*self._mine())  # type: ignore[arg-type]
                .values(stage=stage, progress=value)
                .returning(Job.id)
            ).first()
        if not changed:
            raise JobGone

    def keep_alive(self) -> None:
        while not self._stop.wait(HEARTBEAT_SECONDS):
            try:
                with Session.begin() as db:
                    db.execute(
                        update(Job)
                        .where(*self._mine())  # type: ignore[arg-type]
                        .values(heartbeat_at=func.now())
                    )
            except Exception:
                log.exception("heartbeat failed")

    def stop(self) -> None:
        self._stop.set()

    def finish(self, transcript: Transcript | None, provider: str, error: str | None) -> bool:
        """Save the result in one step. Returns False if the job is no longer ours."""
        with Session.begin() as db:
            job = db.scalar(select(Job).where(*self._mine()).with_for_update())  # type: ignore[arg-type]
            if job is None:
                return False
            lecture = db.get_one(Lecture, self.lecture_id)
            job.status, job.error = ("failed", error) if transcript is None else ("done", None)
            if transcript is None:
                lecture.status = _after_failure(lecture)
                return True
            lecture.status = "ready"
            earlier = list(lecture.segments)
            lecture.version += 1
            lecture.provider, lecture.model = provider, transcript.model
            lecture.billed_seconds = transcript.billed_seconds
            segments = [
                Segment(
                    user_id=lecture.user_id,
                    lecture_id=lecture.id,
                    version=lecture.version,
                    position=i,
                    start_ms=piece.start_ms,
                    end_ms=piece.end_ms,
                    original_text=piece.text,
                    language=piece.language,
                    words=[vars(word) for word in piece.words],
                    provider=provider,
                    model=transcript.model,
                )
                for i, piece in enumerate(transcript.pieces)
            ]
            carry_over(earlier, segments)
            db.add_all(segments)
            if not lecture.keep_media and transcript.pieces:
                lecture.media_file = None
        return True


def _after_failure(lecture: Lecture) -> str:
    """If "Transcribe again" fails, the earlier captions are still there and still shown."""
    return "ready" if lecture.version else "failed"


def claim_next() -> Claim | None:
    with Session.begin() as db:
        lost = and_(Job.status == "running", Job.heartbeat_at < func.now() - LOST_AFTER)
        job = db.scalar(
            select(Job)
            .where(or_(Job.status == "queued", lost))
            .order_by(Job.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if job is None:
            return None
        if job.attempts >= MAX_ATTEMPTS:
            job.status = "failed"
            job.error = "Making captions stopped unexpectedly several times. You can retry."
            lecture = db.get_one(Lecture, job.lecture_id)
            lecture.status = _after_failure(lecture)
            return None
        job.status, job.stage, job.progress = "running", "preparing", 0
        job.attempts += 1
        job.heartbeat_at = func.now()
        db.flush()
        return Claim(job)


def run(claim: Claim) -> None:
    provider = get_provider()
    threading.Thread(target=claim.keep_alive, daemon=True).start()
    transcript, error = None, None
    try:
        transcript = _transcribe(claim)
    except JobGone:
        log.info("job %s: lecture was deleted", claim.job_id)
    except (media.MediaError, SpeechError) as problem:
        error = str(problem)
    except Exception:
        log.exception("job %s failed", claim.job_id)
        error = "Something went wrong while making captions. Your file is safe. You can retry."
    finally:
        claim.stop()
    claim.finish(transcript, provider.name, error)
    _clean_up(claim.lecture_id)


def _transcribe(claim: Claim) -> Transcript:
    folder = storage.lecture_dir(claim.lecture_id)
    with Session() as db:
        lecture = db.get(Lecture, claim.lecture_id)
        if lecture is None or lecture.media_file is None:
            raise JobGone
        source = folder / lecture.media_file
        course = lecture.course.name if lecture.course else ""
        title = lecture.title
        terms = [term.term for term in lecture.course.terms] if lecture.course else []

    info = media.probe(source)
    audio = folder / "audio.wav"
    media.extract_audio(source, audio, info, lambda p: claim.progress("preparing", p / 2))
    _check_length(claim.lecture_id, audio)
    if info.suffix is None:
        playable = folder / "playable.mp4"
        media.make_playable(
            source, playable, info, lambda p: claim.progress("preparing", 0.5 + p / 2)
        )
        with Session.begin() as db:
            db.execute(
                update(Lecture)
                .where(Lecture.id == claim.lecture_id)
                .values(media_file=playable.name)
            )

    claim.progress("transcribing", 0)
    options = SpeechOptions(
        terms=terms, description=f"University lecture. Course: {course}. Title: {title}"
    )
    return asyncio.run(
        get_provider().transcribe_file(audio, options, lambda p: claim.progress("transcribing", p))
    )


def _check_length(lecture_id: uuid.UUID, audio: Path) -> None:
    """Some recordings do not state their length, so measure it before paying for captions."""
    with wave.open(str(audio), "rb") as wav:
        duration_ms = wav.getnframes() * 1000 // wav.getframerate()
    if duration_ms > settings.max_lecture_minutes * 60_000:
        raise media.MediaError(
            f"This lecture is longer than {settings.max_lecture_minutes} minutes. Split it into "
            "parts and add them one by one."
        )
    with Session.begin() as db:
        db.execute(
            update(Lecture)
            .where(Lecture.id == lecture_id, Lecture.duration_ms.is_(None))
            .values(duration_ms=duration_ms)
        )


def _clean_up(lecture_id: uuid.UUID) -> None:
    """Keep only the file the lecture still points to."""
    with Session() as db:
        lecture = db.get(Lecture, lecture_id)
    if lecture is None or lecture.media_file is None:
        storage.remove_lecture_files(lecture_id)
        return
    for file in storage.lecture_dir(lecture_id).iterdir():
        if file.name != lecture.media_file:
            try:
                file.unlink()
            except OSError:
                log.warning("could not delete a leftover file of lecture %s", lecture_id)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    log.info("worker ready, speech provider: %s", settings.speech_provider)
    swept = 0.0
    while True:
        try:
            if time.monotonic() - swept > 600 or not swept:
                storage.sweep()
                swept = time.monotonic()
            claim = claim_next()
            if claim:
                run(claim)
                continue
        except Exception:
            log.exception("worker problem, trying again")
            time.sleep(4)
        time.sleep(1)


if __name__ == "__main__":
    main()
