import os
import subprocess
import sys
import tempfile
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest

SERVER = "postgresql://lecturebridge:lecturebridge@127.0.0.1:5433"
os.environ.update(
    APP_ENV="test",
    DATABASE_URL=SERVER.replace("postgresql", "postgresql+psycopg") + "/lecturebridge_test",
    STORAGE_DIR=tempfile.mkdtemp(prefix="lecturebridge-test-"),
    SPEECH_PROVIDER="fake",
    OPENAI_API_KEY="",
)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def database() -> None:
    with psycopg.connect(SERVER + "/postgres", autocommit=True) as db:
        db.execute("DROP DATABASE IF EXISTS lecturebridge_test WITH (FORCE)")
        db.execute("CREATE DATABASE lecturebridge_test")
    api = Path(__file__).parents[1]
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=api, check=True)


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app) as client:
        yield client
        for lecture in client.get("/api/lectures").json():
            client.delete(f"/api/lectures/{lecture['id']}")


def make_media(path: Path, *codec: str, video: bool = True) -> Path:
    """Six seconds with sound at 1.0-2.5 s and 4.0-5.0 s, and quiet in between."""
    sound = "sine=300:d=6,volume='if(between(t,1,2.5)+between(t,4,5),1,0.001)':eval=frame"
    args = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", sound]
    if video:
        args += ["-f", "lavfi", "-i", "testsrc=s=160x120:r=10:d=6"]
    subprocess.run([*args, *codec, str(path)], check=True)
    return path


@pytest.fixture(scope="session")
def mp4(tmp_path_factory: pytest.TempPathFactory) -> Path:
    return make_media(tmp_path_factory.mktemp("media") / "lecture.mp4", "-pix_fmt", "yuv420p")
