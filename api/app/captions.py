"""Turn transcript segments into captions: at most two lines, about 42 visible characters each."""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Protocol

from app.text import visible_length

LINE = 42
MIN_SHOW_MS = 1000


class Timed(Protocol):
    @property
    def start_ms(self) -> int: ...
    @property
    def end_ms(self) -> int: ...
    @property
    def original_text(self) -> str: ...


@dataclass
class Cue:
    segment: int  # position in the segment list
    start_ms: int
    end_ms: int
    lines: list[str]


def build_cues(segments: Iterable[Timed]) -> list[Cue]:
    cues: list[Cue] = []
    for index, segment in enumerate(segments):
        pages = paginate(segment.original_text)
        lengths = [sum(map(visible_length, page)) for page in pages]
        # A long segment shares its measured time between its captions by length. This is only
        # for display and is never stored as a measured time.
        length, shown = segment.end_ms - segment.start_ms, 0
        for page, size in zip(pages, lengths, strict=True):
            start = segment.start_ms + length * shown // sum(lengths)
            shown += size
            end = segment.start_ms + length * shown // sum(lengths)
            cues.append(Cue(index, start, end, page))
    for i, cue in enumerate(cues):
        longest = cues[i + 1].start_ms if i + 1 < len(cues) else cue.start_ms + MIN_SHOW_MS
        cue.end_ms = max(cue.end_ms, min(cue.start_ms + MIN_SHOW_MS, longest))
    return cues


def paginate(text: str) -> list[list[str]]:
    """Split into captions of similar length, so no caption flashes by with a single word."""
    words = text.split()
    pages = _fill(words, LINE * 2)
    total = visible_length(text)
    for limit in range(total // max(len(pages), 1), LINE * 2):
        even = _fill(words, limit)
        if len(even) <= len(pages):
            return even
    return pages


def _fill(words: list[str], limit: int) -> list[list[str]]:
    pages: list[list[str]] = []
    page: list[str] = []
    for word in words:
        lines = _wrap([*page, word])
        size = visible_length(" ".join([*page, word]))
        ended = page and re.search(r"[।.?!]$", page[-1]) and size > limit * 0.6
        if page and (len(lines) > 2 or size > limit or ended):
            pages.append(_wrap(page))
            page = []
        page.append(word)
    return [*pages, _wrap(page)] if page else pages


def _wrap(words: list[str]) -> list[str]:
    lines: list[str] = []
    for word in words:
        if lines and visible_length(f"{lines[-1]} {word}") <= LINE:
            lines[-1] += f" {word}"
        else:
            lines.append(word)
    return lines


def to_srt(cues: list[Cue]) -> str:
    return "".join(
        f"{i}\n{_clock(cue.start_ms, ',')} --> {_clock(cue.end_ms, ',')}\n"
        + "\n".join(cue.lines)
        + "\n\n"
        for i, cue in enumerate(cues, 1)
    )


def to_vtt(cues: list[Cue]) -> str:
    def escape(line: str) -> str:
        return line.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    return "WEBVTT\n\n" + "".join(
        f"{_clock(cue.start_ms, '.')} --> {_clock(cue.end_ms, '.')}\n"
        + "\n".join(map(escape, cue.lines))
        + "\n\n"
        for cue in cues
    )


def _clock(ms: int, mark: str) -> str:
    seconds, ms = divmod(ms, 1000)
    return f"{seconds // 3600:02}:{seconds // 60 % 60:02}:{seconds % 60:02}{mark}{ms:03}"
