"""Cut audio at silences, for providers that return text without times."""

import io
import wave
from pathlib import Path

import numpy as np
import numpy.typing as npt

Levels = npt.NDArray[np.float64]

FRAME_MS = 20
SILENT_DB = -60.0  # a file that never gets louder than this has no speech
PAUSE_MS = 300  # a quiet stretch this long is a place to cut
PADDING_MS = 200  # kept around speech so soft first and last sounds survive
JOIN_GAP_MS = 800
TARGET_MS = 6000  # short pieces are joined up to this length, to give the model context
MAX_MS = 8000  # longer speech without a pause is cut at its quietest moment
MIN_CUT_MS = 3000
MIN_REST_MS = 1000


def measure_levels(audio: Path) -> Levels:
    """Loudness of each frame in dB. Reads in blocks, so a long lecture stays small in memory."""
    blocks = []
    with wave.open(str(audio), "rb") as wav:
        frame = wav.getframerate() * FRAME_MS // 1000
        while data := wav.readframes(frame * 3000):
            samples = np.frombuffer(data, dtype="<i2").astype(np.float64) / 32768
            samples = np.pad(samples, (0, -len(samples) % frame)).reshape(-1, frame)
            blocks.append(10 * np.log10(np.mean(samples**2, axis=1) + 1e-10))
    return np.concatenate(blocks) if blocks else np.array([])


def find_pieces(levels: Levels) -> list[tuple[int, int]]:
    """Start and end of each piece in ms, in order and without overlap."""
    if not len(levels) or np.percentile(levels, 99) < SILENT_DB:
        return []
    # The 2nd percentile, because some teachers hardly pause.
    floor, peak = np.percentile(levels, [2, 99])
    floor = max(floor, -75.0)  # digital silence is far quieter than any real room
    # Low on purpose: sending some noise costs little, dropping speech loses a caption.
    threshold = floor + max(3.0, 0.2 * (peak - floor))
    loud = np.ones(len(levels), bool) if peak - floor < 6 else levels > threshold

    runs = _speech_runs(loud)
    parts = [part for run in runs for part in _split_long(levels, *run)]

    joined: list[tuple[int, int]] = []
    for start, end in parts:
        if (
            joined
            and start - joined[-1][1] <= JOIN_GAP_MS // FRAME_MS
            and end - joined[-1][0] <= TARGET_MS // FRAME_MS
        ):
            joined[-1] = (joined[-1][0], end)
        else:
            joined.append((start, end))
    return [(start * FRAME_MS, end * FRAME_MS) for start, end in joined]


def _speech_runs(loud: npt.NDArray[np.bool_]) -> list[tuple[int, int]]:
    edges = np.flatnonzero(np.diff(np.concatenate(([0], loud.astype(np.int8), [0]))))
    runs: list[tuple[int, int]] = []
    for start, end in edges.reshape(-1, 2).tolist():
        if runs and start - runs[-1][1] < PAUSE_MS // FRAME_MS:
            runs[-1] = (runs[-1][0], end)
        else:
            runs.append((start, end))

    pad = PADDING_MS // FRAME_MS
    padded: list[tuple[int, int]] = []
    for i, (start, end) in enumerate(runs):
        before = (runs[i - 1][1] + start) // 2 if i else 0
        after = (end + runs[i + 1][0]) // 2 if i + 1 < len(runs) else len(loud)
        padded.append((max(start - pad, before), min(end + pad, after)))
    return padded


def _split_long(levels: Levels, start: int, end: int) -> list[tuple[int, int]]:
    parts = []
    while end - start > MAX_MS // FRAME_MS:
        low = start + MIN_CUT_MS // FRAME_MS
        high = min(start + MAX_MS // FRAME_MS, end - MIN_REST_MS // FRAME_MS)
        smooth = np.convolve(levels[low - 2 : high + 2], np.ones(5) / 5, "valid")
        cut = low + int(np.argmin(smooth))
        parts.append((start, cut))
        start = cut
    return [*parts, (start, end)]


def read_piece(audio: Path, start_ms: int, end_ms: int) -> bytes:
    """One piece as a WAV file."""
    with wave.open(str(audio), "rb") as wav:
        rate = wav.getframerate()
        first = start_ms * rate // 1000
        wav.setpos(min(first, wav.getnframes()))
        data = wav.readframes(end_ms * rate // 1000 - first)
    out = io.BytesIO()
    with wave.open(out, "wb") as piece:
        piece.setnchannels(1)
        piece.setsampwidth(2)
        piece.setframerate(rate)
        piece.writeframes(data)
    return out.getvalue()
