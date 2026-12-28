import shutil
import time
import uuid
from pathlib import Path

from sqlalchemy import select

from app.config import settings
from app.db import Session
from app.models import Lecture


def incoming_dir() -> Path:
    path = settings.storage_dir / "incoming"
    path.mkdir(parents=True, exist_ok=True)
    return path


def lecture_dir(lecture_id: uuid.UUID) -> Path:
    return settings.storage_dir / "media" / str(lecture_id)


def remove_lecture_files(lecture_id: uuid.UUID) -> None:
    """Windows refuses to delete a file that is still playing. `sweep` removes those later."""
    shutil.rmtree(lecture_dir(lecture_id), ignore_errors=True)


def sweep() -> None:
    """Remove files that no lecture owns, and uploads that stopped halfway."""
    now = time.time()
    for upload in incoming_dir().iterdir():
        if now - upload.stat().st_mtime > 24 * 3600:
            upload.unlink(missing_ok=True)
    media = settings.storage_dir / "media"
    if not media.exists():
        return
    # Five minutes, because a new lecture's files are in place just before its row is saved.
    old = [d for d in media.iterdir() if now - d.stat().st_mtime > 300]
    with Session() as db:
        known = {str(lecture_id) for lecture_id in db.scalars(select(Lecture.id))}
    for folder in old:
        if folder.name not in known:
            shutil.rmtree(folder, ignore_errors=True)
