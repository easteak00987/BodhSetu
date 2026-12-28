"""OpenAI file transcription.

Docs read 2026-12-28: https://developers.openai.com/api/docs/guides/speech-to-text
`gpt-transcribe` returns text, languages and token log probabilities, but no times. So we cut
at silences and each piece keeps its own measured start and end.
"""

import asyncio
import logging
import math
import re
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Protocol

import openai
from openai.types.audio import Transcription

from app.speech.base import Piece, SpeechError, SpeechOptions, Transcript, Word
from app.speech.cutting import find_pieces, measure_levels, read_piece
from app.text import normalise

log = logging.getLogger(__name__)

MODEL = "gpt-transcribe"
PARALLEL_REQUESTS = 8


class OpenAISpeech:
    name = "openai"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def transcribe_file(
        self, audio: Path, options: SpeechOptions, on_progress: Callable[[float], None]
    ) -> Transcript:
        if not self.api_key:
            raise SpeechError(
                "The caption service is not set up yet: OPENAI_API_KEY is missing from the "
                ".env file. Add it, restart the app, then retry."
            )
        spans = await asyncio.to_thread(lambda: find_pieces(measure_levels(audio)))
        limit = asyncio.Semaphore(PARALLEL_REQUESTS)
        done = 0
        billed: list[float | None] = []

        async def one(client: openai.AsyncOpenAI, start_ms: int, end_ms: int) -> Piece | None:
            nonlocal done
            async with limit:
                data = await asyncio.to_thread(read_piece, audio, start_ms, end_ms)
                result = await self._send(client, data, options)
            done += 1
            on_progress(done / len(spans))
            usage = result.usage
            billed.append(usage.seconds if usage and usage.type == "duration" else None)
            words = words_with_confidence(result.text, result.logprobs)
            if not words:
                return None
            languages = [item.code for item in result.languages or []]
            text = " ".join(word.text for word in words)
            return Piece(start_ms, end_ms, text, ",".join(languages) or None, words)

        # shortcut: a failed lecture is sent again from the start on retry, about USD 0.27 an
        # hour. Save finished pieces if that happens often.
        async with openai.AsyncOpenAI(api_key=self.api_key, max_retries=5, timeout=60) as client:
            try:
                async with asyncio.TaskGroup() as group:
                    tasks = [group.create_task(one(client, *span)) for span in spans]
            except ExceptionGroup as failed:
                raise explain(failed.exceptions[0]) from failed

        pieces = [piece for task in tasks if (piece := task.result())]
        seconds = [value for value in billed if value is not None]
        return Transcript(pieces, MODEL, sum(seconds) if len(seconds) == len(billed) else None)

    async def _send(
        self, client: openai.AsyncOpenAI, data: bytes, options: SpeechOptions
    ) -> Transcription:
        return await client.audio.transcriptions.create(
            model=MODEL,
            file=("piece.wav", data, "audio/wav"),
            response_format="json",
            include=["logprobs"],
            languages=options.languages,
            keywords=[clean_hint(term) for term in options.terms] or openai.omit,
            prompt=clean_hint(options.description) or openai.omit,
        )


def clean_hint(text: str) -> str:
    """OpenAI refuses the whole request if a hint contains < > or a line break."""
    return normalise(re.sub(r"[<>]", " ", text))


class TokenScore(Protocol):
    @property
    def token(self) -> str | None: ...
    @property
    def bytes(self) -> Sequence[float] | None: ...
    @property
    def logprob(self) -> float | None: ...


def words_with_confidence(text: str, tokens: Sequence[TokenScore] | None) -> list[Word]:
    """Split into words. A word is as sure as its least sure token.

    One Bangla letter can be split across tokens, so tokens are matched by bytes. If they do
    not match the text exactly, confidence is missing rather than guessed.
    """
    raw = text.encode()
    scores: list[float | None] = []
    joined = b""
    for token in tokens or []:
        part = (
            bytes(int(b) for b in token.bytes)
            if token.bytes is not None
            else (token.token or "").encode()
        )
        joined += part
        scores += [token.logprob] * len(part)
    offset = joined.find(raw) if raw and joined.strip() == raw.strip() else -1

    words = []
    for match in re.finditer(rb"\S+", raw):
        confidence = None
        if offset >= 0:
            found = scores[offset + match.start() : offset + match.end()]
            known = [score for score in found if score is not None]
            if len(known) == len(found):
                confidence = round(math.exp(min(known)), 4)
        words.append(Word(normalise(match.group().decode()), confidence=confidence))
    return [word for word in words if word.text]


def explain(error: Exception) -> Exception:
    """Turn an OpenAI error into a message for the student. Anything else is our own bug."""
    if isinstance(error, openai.APIStatusError):
        log.error("OpenAI error %s: %s", error.status_code, error.code)
    if isinstance(error, openai.AuthenticationError | openai.PermissionDeniedError):
        return SpeechError(
            "OpenAI did not accept the API key. Check OPENAI_API_KEY in the .env file, "
            "restart the app, then retry."
        )
    if isinstance(error, openai.RateLimitError):
        if error.code == "insufficient_quota":
            return SpeechError(
                "The OpenAI account has no credit left. Add credit on the OpenAI billing page, "
                "then retry."
            )
        return SpeechError("OpenAI is receiving too many requests. Wait a minute, then retry.")
    if isinstance(error, openai.BadRequestError):
        return SpeechError(
            f"OpenAI refused the request ({error.code or error.status_code}). Retrying will not "
            "help: this needs a fix in LectureBridge."
        )
    if isinstance(error, openai.APIConnectionError):
        return SpeechError("Could not reach OpenAI. Check the internet connection, then retry.")
    if isinstance(error, openai.APIStatusError):
        return SpeechError(
            f"OpenAI could not make the captions (error {error.status_code}). Retry in a few "
            "minutes."
        )
    return error
