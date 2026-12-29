"""Phase 2: corrections, course words, suggestions, review links, transcribing again."""

import asyncio
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from test_lectures import upload, work

from app import lectures, slides, suggestions, worker
from app.config import settings
from app.corrections import show
from app.db import Session
from app.llm.base import Fix, UnsureLine
from app.main import app
from app.models import Course, GlossaryTerm, Lecture, ReviewLink, Segment, SegmentRevision, User
from app.speech.base import SpeechOptions
from app.speech.fake import FakeSpeech

FIRST = "আজ আমরা Database Normalization নিয়ে আলোচনা করব।"


@pytest.fixture
def unsure(monkeypatch: pytest.MonkeyPatch) -> None:
    """The made-up captions here have no low score, so raise the line instead."""
    monkeypatch.setattr(settings, "unsure_below", 0.96)


def ready(client: TestClient, mp4: Path, **params: Any) -> tuple[str, dict[str, Any]]:
    url = f"/api/lectures/{upload(client, mp4, **params)['id']}"
    work()
    return url, client.get(url).json()


def originals() -> dict[uuid.UUID, str]:
    with Session() as db:
        return {s.id: s.original_text for s in db.scalars(select(Segment))}


def line(text: str, scores: list[float | None], *revisions: SegmentRevision) -> Segment:
    words = [{"text": w, "confidence": c} for w, c in zip(text.split(), scores, strict=True)]
    return Segment(
        start_ms=0, end_ms=1000, original_text=text, words=words, revisions=list(revisions)
    )


def fix(text: str, kind: str = "confirmed") -> SegmentRevision:
    return SegmentRevision(text=text, kind=kind, made_by="student")


def test_unsure_words() -> None:
    assert show(line("the normal station form", [0.9, 0.3, 0.59, None])).unsure == [1, 2]
    # A word a person changed is checked. The other doubt stays, in its new place.
    shown = show(line("a normal station fom", [0.9, 0.3, 0.9, 0.2], fix("so a Normal station fom")))
    assert shown.corrected and shown.unsure == [4]
    # Sending the same text means the whole line is right.
    shown = show(line("a fom", [0.9, 0.2], fix("a fom")))
    assert not shown.unsure and not shown.corrected


def test_correct_history_and_undo(client: TestClient, mp4: Path) -> None:
    url, detail = ready(client, mp4)
    before = originals()
    segment = detail["segments"][0]
    line_url = f"{url}/segments/{segment['id']}"
    assert client.post(f"{line_url}/undo").status_code == 409

    fixed = "আজ আমরা Database Normalisation শিখব।"
    assert client.post(f"{line_url}/text", json={"text": f"  {fixed} "}).status_code == 204
    detail = client.get(url).json()
    assert detail["segments"][0]["text"] == fixed and detail["segments"][0]["corrected"]
    assert "শিখব" in " ".join(detail["cues"][0]["lines"])
    assert "শিখব" in client.get(f"{url}/captions.srt").text
    assert "শিখব" in client.get(f"{url}/captions.vtt").text

    history = client.get(f"{line_url}/history").json()
    assert history["original_text"] == FIRST
    assert [(r["text"], r["made_by"]) for r in history["revisions"]] == [(fixed, "student")]
    assert client.post(f"{line_url}/undo").status_code == 204
    assert client.get(url).json()["segments"][0]["text"] == FIRST
    assert client.get(f"{line_url}/history").json()["revisions"][0]["undone"]
    for bad in ("", "   ", "x" * 2001):
        assert client.post(f"{line_url}/text", json={"text": bad}).status_code == 422
    assert originals() == before


def test_suggestions_wait_for_a_person(client: TestClient, mp4: Path, unsure: None) -> None:
    url, detail = ready(client, mp4)
    before = originals()
    assert detail["can_suggest"] and detail["segments"][0]["unsure"]
    assert client.post(f"{url}/suggestions").json() == 2
    segment = client.get(url).json()["segments"][0]
    assert segment["text"] == FIRST and segment["suggestion"].startswith("উদাহরণ")
    assert "উদাহরণ" not in client.get(f"{url}/captions.srt").text
    assert client.post(f"{url}/suggestions").json() == 0  # nothing is asked twice

    line_url = f"{url}/segments/{segment['id']}"
    client.post(f"{line_url}/text", json={"text": segment["suggestion"]})
    segment = client.get(url).json()["segments"][0]
    assert segment["text"].startswith("উদাহরণ") and segment["suggestion"] is None
    client.post(f"{line_url}/undo")
    client.post(f"{line_url}/undo")  # now the suggestion itself is turned down
    segment = client.get(url).json()["segments"][0]
    assert segment["text"] == FIRST and segment["suggestion"] is None
    assert originals() == before


class Model:
    def __init__(self, *fixes: Fix) -> None:
        self.fixes, self.asked = list(fixes), list[UnsureLine]()

    async def suggest_fixes(
        self, lines: list[UnsureLine], terms: list[str], about: str
    ) -> list[Fix]:
        self.asked = lines
        return self.fixes


def test_bad_suggestions_are_dropped() -> None:
    lecture = Lecture(
        title="x",
        segments=[
            line("second normal station ok", [0.9, 0.9, 0.3, 0.9]),
            line("সব ঠিক আছে", [0.9, 0.9, 0.9]),
            line("প্রতিটি টেবিলের row", [0.9, 0.2, 0.9]),
        ],
    )

    def ask(*fixes: Fix) -> dict[int, str]:
        return asyncio.run(suggestions.find(lecture, Model(*fixes)))

    assert ask(Fix(0, "normal station", "Normal Form")) == {0: "second Normal Form ok"}
    assert ask(Fix(0, "second", "third")) == {}  # not an unsure word
    assert ask(Fix(0, "stat", "x")) == {}  # part of a word
    assert ask(Fix(2, "টেবিল", "x")) == {}  # part of a Bangla word
    assert ask(Fix(1, "ঠিক", "x")) == {} and ask(Fix(9, "a", "b")) == {}  # not asked about
    assert ask(Fix(0, "station", "")) == {} and ask(Fix(0, "station", "y" * 200)) == {}


def test_course_words_work_without_a_language_model() -> None:
    term = GlossaryTerm(term="Normal Form", other_spellings=["normal station"])
    lecture = Lecture(
        title="x",
        course=Course(name="Databases", terms=[term]),
        segments=[line("second normal station", [0.9, 0.9, 0.3])],
    )
    assert asyncio.run(suggestions.find(lecture, None)) == {0: "second Normal Form"}


def test_course_words(client: TestClient, mp4: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    course = client.post("/api/courses", json={"name": " Databases 2 "}).json()
    assert client.post("/api/courses", json={"name": "Databases 2"}).json()["id"] == course["id"]
    url = f"/api/courses/{course['id']}/terms"
    body = {"terms": [{"term": "3NF"}, {"term": "Primary Key", "other_spellings": ["primari ki"]}]}
    assert len(client.post(url, json=body).json()["terms"]) == 2
    again = {"terms": [{"term": "primary key", "other_spellings": ["praimari"]}]}
    terms = client.post(url, json=again).json()["terms"]
    assert [t["other_spellings"] for t in terms] == [[], ["primari ki", "praimari"]]
    for bad in ("", "<b>", "x" * 81):
        assert client.post(url, json={"terms": [{"term": bad}]}).status_code == 422
    many = {"terms": [{"term": f"word {i}"} for i in range(99)]}
    assert client.post(url, json=many).status_code == 422

    sent: list[SpeechOptions] = []
    real = FakeSpeech.transcribe_file

    async def spy(self: FakeSpeech, audio: Path, options: SpeechOptions, on_progress: Any) -> Any:
        sent.append(options)
        return await real(self, audio, options, on_progress)

    monkeypatch.setattr(FakeSpeech, "transcribe_file", spy)
    ready(client, mp4, course="Databases 2")
    assert sorted(sent[0].terms) == ["3NF", "Primary Key"]

    assert client.delete(f"{url}/{terms[0]['id']}").status_code == 204
    assert client.delete(f"{url}/{terms[0]['id']}").status_code == 404
    names = {c["name"]: len(c["terms"]) for c in client.get("/api/courses").json()}
    assert names["Databases 2"] == 1


def pdf(text: str) -> bytes:
    """The smallest PDF with real text in it."""
    stream = f"BT /F1 12 Tf 20 100 Td ({text}) Tj ET"
    parts = [
        "<</Type/Catalog/Pages 2 0 R>>",
        "<</Type/Pages/Kids[3 0 R]/Count 1>>",
        "<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 200]/Contents 4 0 R"
        "/Resources<</Font<</F1 5 0 R>>>>>>",
        f"<</Length {len(stream)}>>stream\n{stream}\nendstream",
        "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ]
    out, places = "%PDF-1.4\n", []
    for i, part in enumerate(parts, 1):
        places.append(len(out))
        out += f"{i} 0 obj{part}endobj\n"
    table = "".join(f"{place:010} 00000 n \n" for place in places)
    end = f"trailer<</Size 6/Root 1 0 R>>\nstartxref\n{len(out)}\n%%EOF"
    return (out + f"xref\n0 6\n0000000000 65535 f \n{table}" + end).encode()


def test_words_from_slides(client: TestClient) -> None:
    course = client.post("/api/courses", json={"name": "Slides"}).json()
    url = f"/api/courses/{course['id']}"
    client.post(f"{url}/terms", json={"terms": [{"term": "SQL"}]})
    found = client.post(f"{url}/slides", content=pdf("the Third Normal Form in SQL and 3NF"))
    assert found.status_code == 200 and found.json() == ["Third Normal Form", "3NF"]
    assert len(client.get("/api/courses").json()[-1]["terms"]) == 1  # nothing is added by itself
    for bad in (b"", b"hello", b"%PDF-1.4 broken"):
        assert client.post(f"{url}/slides", content=bad).status_code == 422
    assert client.post(f"{url}/slides", content=pdf("")).status_code == 422


def test_slide_words_are_ranked() -> None:
    lines = ["functional dependency", "functional tables", "Chapter ONE", "a dependency"]
    assert slides.candidates(lines)[:2] == ["functional", "dependency"]


def test_review_link(client: TestClient, mp4: Path) -> None:
    url, detail = ready(client, mp4, title="Mine")
    other_url, other = ready(client, mp4, title="Other")
    before = originals()
    link = client.post(f"{url}/links", json={"role": "teacher", "days": 1}).json()
    review = f"/api/review/{link['token']}"
    opened = client.get(review).json()
    assert opened["title"] == "Mine" and "id" not in opened
    assert client.get(f"{review}/media").status_code == 200

    mine, theirs = detail["segments"][0]["id"], other["segments"][0]["id"]
    body = {"text": "ঠিক করা লাইন"}
    assert client.post(f"{review}/segments/{mine}/text", json=body).status_code == 204
    assert client.post(f"{review}/segments/{theirs}/text", json=body).status_code == 404
    history = client.get(f"{url}/segments/{mine}/history").json()
    assert history["revisions"][0]["made_by"] == "teacher"
    assert not client.get(other_url).json()["segments"][0]["corrected"]
    assert originals() == before

    # The token is not readable afterwards, from the API or from the database.
    listed = client.get(f"{url}/links").json()
    assert [x["id"] for x in listed] == [link["id"]] and "token" not in listed[0]
    with Session() as db:
        assert db.scalars(select(ReviewLink)).one().token_hash != link["token"]

    assert client.delete(f"{other_url}/links/{link['id']}").status_code == 404
    assert client.delete(f"{url}/links/{link['id']}").status_code == 204
    for path in ("", "/media"):
        assert client.get(review + path).status_code == 404
    assert client.post(f"{review}/segments/{mine}/text", json=body).status_code == 404
    assert client.get(f"{url}/links").json() == []


def test_review_link_expires(client: TestClient, mp4: Path) -> None:
    url, _ = ready(client, mp4)
    token = client.post(f"{url}/links", json={"role": "classmate"}).json()["token"]
    assert client.get(f"/api/review/{token}").status_code == 200
    with Session.begin() as db:
        db.execute(update(ReviewLink).values(expires_at=func.now() - timedelta(seconds=1)))
    assert client.get(f"/api/review/{token}").status_code == 404
    assert client.get("/api/review/guess").status_code == 404
    assert client.post(f"{url}/links", json={"role": "admin"}).status_code == 422
    assert client.post(f"{url}/links", json={"role": "teacher", "days": 999}).status_code == 422


def test_transcribe_again_keeps_corrections(client: TestClient, mp4: Path) -> None:
    url, detail = ready(client, mp4)
    segment = detail["segments"][1]["id"]
    client.post(f"{url}/segments/{segment}/text", json={"text": "আমার ঠিক করা লাইন"})
    before = originals()
    assert client.post(f"{url}/again").json()["status"] == "processing"
    assert client.post(f"{url}/again").status_code == 409
    assert len(client.get(url).json()["segments"]) == 2  # still readable meanwhile
    work()
    detail = client.get(url).json()
    assert [s["text"] for s in detail["segments"]] == [FIRST, "আমার ঠিক করা লাইন"]
    assert detail["segments"][1]["id"] != segment
    after = originals()
    assert len(after) == 4 and before.items() <= after.items()  # version 1 is untouched


def test_failing_again_keeps_the_captions(client: TestClient, mp4: Path) -> None:
    url, _ = ready(client, mp4)
    client.patch(url, json={"title": "Now [fail]"})
    client.post(f"{url}/again")
    work()
    detail = client.get(url).json()
    assert detail["status"] == "ready" and detail["error"] and len(detail["segments"]) == 2


def test_again_needs_the_recording(client: TestClient, mp4: Path) -> None:
    url, _ = ready(client, mp4, keep_media=False)
    assert client.post(f"{url}/again").status_code == 409
    assert worker.claim_next() is None


def test_another_student_sees_nothing(client: TestClient, mp4: Path) -> None:
    url, detail = ready(client, mp4)
    course = next(c for c in client.get("/api/courses").json() if c["name"] == "Databases")
    link = client.post(f"{url}/links", json={"role": "teacher"}).json()
    line_url = f"{url}/segments/{detail['segments'][0]['id']}"
    stranger = uuid.uuid4()
    with Session.begin() as db:
        db.add(User(id=stranger))
    app.dependency_overrides[lectures.current_user] = lambda: stranger
    try:
        assert client.get("/api/courses").json() == []
        words = {"terms": [{"term": "x"}]}
        course_url = f"/api/courses/{course['id']}"
        refused = [
            client.post(f"{line_url}/text", json={"text": "x"}),
            client.post(f"{line_url}/undo"),
            client.get(f"{line_url}/history"),
            client.post(f"{url}/suggestions"),
            client.post(f"{url}/again"),
            client.get(f"{url}/links"),
            client.post(f"{url}/links", json={"role": "teacher"}),
            client.delete(f"{url}/links/{link['id']}"),
            client.post(f"{course_url}/terms", json=words),
            client.post(f"{course_url}/slides", content=pdf("Third Normal Form")),
            client.delete(f"{course_url}/terms/{uuid.uuid4()}"),
        ]
        assert [r.status_code for r in refused] == [404] * len(refused)
    finally:
        app.dependency_overrides.clear()
