import io
import wave
from pathlib import Path

import numpy as np

from app.speech.cutting import FRAME_MS, find_pieces, measure_levels, read_piece


def levels(*parts: tuple[float, float]) -> np.ndarray[tuple[int], np.dtype[np.float64]]:
    """(seconds, dB) stretches with a little variation."""
    rng = np.random.default_rng(1)
    return np.concatenate(
        [db + rng.uniform(-1, 1, int(seconds * 1000 / FRAME_MS)) for seconds, db in parts]
    )


def test_cuts_in_pauses() -> None:
    pieces = find_pieces(levels((2, -70), (4, -20), (1, -70), (5, -20), (2, -70)))
    assert pieces == [(1800, 6200), (6800, 12200)]


def test_noisy_room_still_finds_the_pause() -> None:
    pieces = find_pieces(levels((3, -38), (4, -18), (1, -38), (4, -18), (3, -38)))
    assert pieces == [(2800, 7200), (7800, 12200)]


def test_short_phrases_are_joined() -> None:
    assert find_pieces(levels((1, -70), (1, -20), (0.5, -70), (1, -20), (1, -70))) == [(800, 3700)]


def test_long_speech_is_cut_at_its_quietest_moment_and_nothing_is_lost() -> None:
    pieces = find_pieces(levels((1, -70), (5, -20), (0.1, -45), (30, -20), (1, -70)))
    assert abs(pieces[0][1] - 6050) <= 40
    assert all(a[1] == b[0] for a, b in zip(pieces, pieces[1:], strict=False))
    assert all(1000 <= end - start <= 8000 for start, end in pieces)
    assert (pieces[0][0], pieces[-1][1]) == (800, 36300)


def test_silence_has_no_pieces_and_steady_sound_is_kept() -> None:
    assert find_pieces(levels((5, -80))) == []
    assert find_pieces(np.array([])) == []
    assert find_pieces(levels((5, -20))) == [(0, 5000)]


def test_reads_the_right_part_of_the_file(tmp_path: Path) -> None:
    path = tmp_path / "a.wav"
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(16000)
        out.writeframes(np.repeat([0, 16384], 16000).astype("<i2").tobytes())
    found = measure_levels(path)
    assert len(found) == 100 and found[0] == -100 and abs(found[-1] + 6.02) < 0.01
    with wave.open(io.BytesIO(read_piece(path, 900, 1100))) as piece:
        samples = np.frombuffer(piece.readframes(99999), "<i2")
    assert len(samples) == 3200 and samples[1599] == 0 and samples[1600] == 16384
