from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol


class SpeechError(Exception):
    """The message is shown to the student, so keep it clear and free of secrets."""


@dataclass
class SpeechOptions:
    languages: list[str] = field(default_factory=lambda: ["bn", "en"])
    terms: list[str] = field(default_factory=list)
    description: str = ""


@dataclass
class Word:
    text: str
    start_ms: int | None = None  # None: the provider gave no time. Never guess one.
    end_ms: int | None = None
    confidence: float | None = None  # None: the provider gave no score. Never guess one.


@dataclass
class Piece:
    start_ms: int
    end_ms: int
    text: str
    language: str | None
    words: list[Word]


@dataclass
class Transcript:
    pieces: list[Piece]
    model: str
    billed_seconds: float | None


class SpeechProvider(Protocol):
    name: str

    async def transcribe_file(
        self, audio: Path, options: SpeechOptions, on_progress: Callable[[float], None]
    ) -> Transcript:
        """`audio` is 16 kHz mono 16-bit WAV."""
        ...
