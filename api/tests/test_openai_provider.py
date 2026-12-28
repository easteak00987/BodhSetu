import asyncio
import json
import math
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx2 as httpx
import numpy as np
import openai
import pytest

from app.speech.base import SpeechError, SpeechOptions, Transcript
from app.speech.openai_provider import OpenAISpeech, clean_hint, words_with_confidence


@dataclass
class Token:
    token: str | None
    bytes: list[float] | None
    logprob: float | None


def tokens(*parts: tuple[bytes, float]) -> list[Token]:
    return [Token(None, [float(b) for b in part], score) for part, score in parts]


def test_a_word_is_as_sure_as_its_least_sure_token() -> None:
    raw = "করব Data".encode()
    words = words_with_confidence(
        "করব Data",
        # The first cut falls in the middle of a Bangla letter.
        tokens((raw[:4], -0.1), (raw[4:9], -1.0), (raw[9:12], -0.2), (raw[12:], -0.05)),
    )
    assert [w.text for w in words] == ["করব", "Data"]
    assert words[0].confidence == round(math.exp(-1.0), 4)
    assert words[1].confidence == round(math.exp(-0.2), 4)
    assert words[0].start_ms is None


@pytest.mark.parametrize("scores", [None, [], tokens((b"other", -0.1))])
def test_confidence_is_missing_rather_than_guessed(scores: list[Token] | None) -> None:
    assert [w.confidence for w in words_with_confidence("two words", scores)] == [None, None]


def test_hints_cannot_break_the_request() -> None:
    assert clean_hint("a <b>\r\n c") == "a b c"


@pytest.fixture
def audio(tmp_path: Path) -> Path:
    """Sound at 1-2 s and 4-5 s."""
    path = tmp_path / "a.wav"
    t = np.arange(6 * 16000) / 16000
    loud = ((t > 1) & (t < 2)) | ((t > 4) & (t < 5))
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(16000)
        out.writeframes((np.sin(t * 2000) * loud * 9000).astype("<i2").tobytes())
    return path


def transcribe(
    audio: Path, monkeypatch: pytest.MonkeyPatch, handler: Any
) -> tuple[Transcript, list[float]]:
    real = openai.AsyncOpenAI

    def client(**kwargs: Any) -> openai.AsyncOpenAI:
        kwargs["max_retries"] = 0
        web = openai.DefaultAsyncHttpxClient(transport=httpx.MockTransport(handler))
        return real(**kwargs, http_client=web)

    monkeypatch.setattr(openai, "AsyncOpenAI", client)
    progress: list[float] = []
    options = SpeechOptions(terms=["3NF"], description="Course: Databases")
    result = asyncio.run(OpenAISpeech("test").transcribe_file(audio, options, progress.append))
    return result, progress


def test_each_piece_keeps_its_own_time(audio: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    bodies = []

    def handler(request: httpx.Request) -> httpx.Response:
        bodies.append(request.content)
        return httpx.Response(
            200,
            json={
                "text": "ঠিক আছে",
                "languages": [{"code": "bn"}],
                "usage": {"type": "duration", "seconds": 2},
            },
        )

    result, progress = transcribe(audio, monkeypatch, handler)
    assert [(p.start_ms, p.end_ms) for p in result.pieces] == [(800, 2200), (3800, 5200)]
    assert result.pieces[0].language == "bn"
    assert result.billed_seconds == 4 and progress == [0.5, 1]
    for part in (b"gpt-transcribe", b"logprobs", b"3NF", b'name="languages[]"', b"Course: Data"):
        assert part in bodies[0]
    assert b"whisper" not in bodies[0]


@pytest.mark.parametrize(
    ("status", "code", "message"),
    [
        (401, "invalid_api_key", "API key"),
        (429, "insufficient_quota", "no credit left"),
        (429, "rate_limit_exceeded", "too many requests"),
        (400, "unsupported_language", "Retrying will not"),
        (500, "server_error", "error 500"),
    ],
)
def test_errors_are_explained(
    audio: Path, monkeypatch: pytest.MonkeyPatch, status: int, code: str, message: str
) -> None:
    body = json.dumps({"error": {"code": code, "message": "x", "type": code}})
    with pytest.raises(SpeechError, match=message):
        transcribe(audio, monkeypatch, lambda _: httpx.Response(status, content=body))


def test_missing_key(audio: Path) -> None:
    with pytest.raises(SpeechError, match="OPENAI_API_KEY"):
        asyncio.run(OpenAISpeech("").transcribe_file(audio, SpeechOptions(), lambda _: None))
