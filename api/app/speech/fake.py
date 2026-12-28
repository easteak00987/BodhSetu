"""Made-up captions for tests and for development with the DEMO DATA banner."""

import asyncio
from collections.abc import Callable
from pathlib import Path

from app.speech.base import Piece, SpeechError, SpeechOptions, Transcript, Word
from app.speech.cutting import find_pieces, measure_levels

LINES = [
    "আজ আমরা Database Normalization নিয়ে আলোচনা করব।",
    "First Normal Form মানে প্রতিটি column-এ একটি করে value থাকবে।",
    "এখন একটা example দেখি।",
    "Primary key ছাড়া এই table-এর প্রতিটি row আলাদা করে চেনা যায় না, তাই আমাদের student ID "
    "এবং course code দুটোই লাগবে।",
]


class FakeSpeech:
    name = "fake"

    async def transcribe_file(
        self, audio: Path, options: SpeechOptions, on_progress: Callable[[float], None]
    ) -> Transcript:
        if "[fail]" in options.description:
            raise SpeechError("Could not reach the speech service. Check the connection, retry.")
        spans = await asyncio.to_thread(lambda: find_pieces(measure_levels(audio)))
        pieces = []
        for i, (start, end) in enumerate(spans):
            text = LINES[i % len(LINES)]
            words = [Word(word, confidence=0.4 if word == "row" else 0.95) for word in text.split()]
            pieces.append(Piece(start, end, text, "bn,en", words))
            on_progress((i + 1) / len(spans))
        return Transcript(pieces, "demo", None)
