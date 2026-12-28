import uuid
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
from conftest import make_media
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.exc import DBAPIError

from app import lectures, media, worker
from app.db import Session
from app.main import app
from app.models import Job, Segment, User
from app.storage import lecture_dir


def upload(client: TestClient, path: Path, **params: Any) -> dict[str, Any]:
    params = {"title": "Normalization", "course": "Databases", **params}
    response = client.post("/api/lectures", params=params, content=path.read_bytes())
    assert response.status_code == 201, response.text
    return dict(response.json())


def work() -> None:
    claim = worker.claim_next()
    assert claim
    worker.run(claim)


def test_upload_to_captions(client: TestClient, mp4: Path) -> None:
    lecture = upload(client, mp4)
    assert lecture["status"] == "processing" and lecture["course"] == "Databases"
    work()
    url = f"/api/lectures/{lecture['id']}"
    detail = client.get(url).json()
    assert detail["status"] == "ready" and detail["demo"]
    starts = [s["start_ms"] for s in detail["segments"]]
    assert len(starts) == 2 and abs(starts[0] - 800) <= 60 and abs(starts[1] - 3800) <= 60
    assert detail["segments"][0]["text"] == "আজ আমরা Database Normalization নিয়ে আলোচনা করব।"

    part = client.get(f"{url}/media", headers={"Range": "bytes=0-9"})
    assert part.status_code == 206 and len(part.content) == 10
    srt = client.get(f"{url}/captions.srt")
    assert "Database" in srt.text and "attachment" in srt.headers["content-disposition"]
    assert client.get(f"{url}/captions.vtt").text.startswith("WEBVTT")
    folder = lecture_dir(uuid.UUID(lecture["id"]))
    assert [f.name for f in folder.iterdir()] == ["source.mp4"]

    assert client.delete(url).status_code == 204
    assert not folder.exists() and client.get(url).status_code == 404


def test_keep_only_the_transcript(client: TestClient, mp4: Path) -> None:
    lecture = upload(client, mp4, keep_media=False)
    work()
    detail = client.get(f"/api/lectures/{lecture['id']}").json()
    assert detail["segments"] and not detail["has_media"]
    assert not lecture_dir(uuid.UUID(lecture["id"])).exists()


def test_failure_keeps_the_file_and_can_be_retried(client: TestClient, mp4: Path) -> None:
    lecture = upload(client, mp4, title="A [fail]", keep_media=False)
    url = f"/api/lectures/{lecture['id']}"
    assert client.post(f"{url}/retry").status_code == 409
    work()
    failed = client.get(url).json()
    assert failed["status"] == "failed" and "speech service" in failed["error"]
    assert failed["has_media"] and (lecture_dir(uuid.UUID(lecture["id"])) / "source.mp4").exists()

    client.patch(url, json={"title": "A"})
    assert client.post(f"{url}/retry").json()["status"] == "processing"
    work()
    assert client.get(url).json()["status"] == "ready"


def test_unplayable_file_is_converted(client: TestClient, tmp_path: Path) -> None:
    path = make_media(tmp_path / "old.mkv", "-c:v", "mpeg4", "-c:a", "ac3")
    lecture = upload(client, path)
    assert client.get(f"/api/lectures/{lecture['id']}/media").status_code == 404
    work()
    folder = lecture_dir(uuid.UUID(lecture["id"]))
    assert [f.name for f in folder.iterdir()] == ["playable.mp4"]
    assert media.probe(folder / "playable.mp4").suffix == ".mp4"


@pytest.mark.parametrize(
    ("name", "codec"),
    [
        ("a.mp3", ["-vn"]),
        ("a.wav", ["-vn"]),
        ("a.m4a", ["-vn"]),
        ("a.webm", ["-c:v", "libvpx", "-c:a", "libopus"]),
    ],
)
def test_other_formats(client: TestClient, tmp_path: Path, name: str, codec: list[str]) -> None:
    path = make_media(tmp_path / name, *codec)
    assert media.probe(path).suffix == path.suffix
    lecture = upload(client, path)
    work()
    assert len(client.get(f"/api/lectures/{lecture['id']}").json()["segments"]) == 2


def test_file_name_does_not_decide_the_type(client: TestClient, tmp_path: Path, mp4: Path) -> None:
    playlist = f"#EXTM3U\n#EXT-X-TARGETDURATION:9\n#EXTINF:9,\nfile:{mp4.as_posix()}\n".encode()
    silent = make_media(tmp_path / "silent.mp4", "-an", "-pix_fmt", "yuv420p").read_bytes()
    for body, message in [
        (b"hello", "not a video"),
        (playlist, "not a video"),
        (silent, "no sound"),
        (b"", "empty"),
    ]:
        response = client.post("/api/lectures", params={"title": "x"}, content=body)
        assert response.status_code == 422 and message in response.json()["detail"]
    assert client.get("/api/lectures").json() == []


def test_input_is_checked(client: TestClient, mp4: Path) -> None:
    for params in ({"title": "  "}, {"title": "x" * 201}, {"title": "x", "course": "y" * 101}):
        assert client.post("/api/lectures", params=params, content=b"x").status_code == 422
    lecture = upload(client, mp4)
    assert client.patch(f"/api/lectures/{lecture['id']}", json={"title": ""}).status_code == 422
    edited = client.patch(f"/api/lectures/{lecture['id']}", json={"course": ""}).json()
    assert edited["course"] is None and edited["title"] == "Normalization"


def test_other_websites_cannot_post(client: TestClient) -> None:
    bad = {"Origin": "https://evil.example"}
    response = client.post("/api/lectures", params={"title": "x"}, content=b"x", headers=bad)
    assert response.status_code == 403


def test_another_student_sees_nothing(client: TestClient, mp4: Path) -> None:
    lecture = upload(client, mp4)
    work()
    other = uuid.uuid4()
    with Session.begin() as db:
        db.add(User(id=other))
    app.dependency_overrides[lectures.current_user] = lambda: other
    try:
        url = f"/api/lectures/{lecture['id']}"
        assert client.get("/api/lectures").json() == []
        for path in ("", "/media", "/captions.srt"):
            assert client.get(url + path).status_code == 404
        assert client.patch(url, json={"title": "x"}).status_code == 404
        assert client.post(url + "/retry").status_code == 404
        assert client.delete(url).status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_original_text_can_never_change(client: TestClient, mp4: Path) -> None:
    upload(client, mp4)
    work()
    with pytest.raises(DBAPIError, match="can never change"), Session.begin() as db:
        db.execute(update(Segment).values(original_text="changed"))


def test_lost_job_is_taken_over_once(client: TestClient, mp4: Path) -> None:
    lecture = upload(client, mp4)
    first = worker.claim_next()
    assert first and worker.claim_next() is None
    with Session.begin() as db:
        db.execute(update(Job).values(heartbeat_at=func.now() - timedelta(minutes=5)))
    second = worker.claim_next()
    assert second and second.attempt == 2
    with pytest.raises(worker.JobGone):
        first.progress("preparing", 1)
    assert not first.finish(None, "fake", "late")
    worker.run(second)
    assert client.get(f"/api/lectures/{lecture['id']}").json()["status"] == "ready"


def test_deleting_during_work_leaves_no_files(client: TestClient, mp4: Path) -> None:
    lecture = upload(client, mp4)
    claim = worker.claim_next()
    assert claim
    client.delete(f"/api/lectures/{lecture['id']}")
    worker.run(claim)
    assert not lecture_dir(uuid.UUID(lecture["id"])).exists()
    with Session() as db:
        assert db.scalar(select(func.count()).select_from(Job)) == 0
