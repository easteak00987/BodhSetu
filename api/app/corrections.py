"""What a segment looks like after people have corrected it.

`Segment.original_text` never changes. Corrections are rows in `segment_revisions`, and the shown
text is the latest confirmed one that was not undone.
"""

from dataclasses import dataclass
from difflib import SequenceMatcher

from app.config import settings
from app.models import Segment, SegmentRevision


@dataclass
class Shown:
    start_ms: int
    end_ms: int
    text: str
    unsure: list[int]  # positions in text.split() of words nobody has checked
    corrected: bool
    suggestion: str | None


def confirmed(segment: Segment) -> list[SegmentRevision]:
    return [r for r in segment.revisions if r.kind == "confirmed" and r.undone_at is None]


def show(segment: Segment) -> Shown:
    text = segment.original_text
    words = [(word["text"], word["confidence"]) for word in segment.words]
    for revision in confirmed(segment):
        new = revision.text.split()
        if revision.text == text:  # a person read the whole line and says it is right
            words = [(word, None) for word in new]
        else:  # only words that a person changed are known to be checked
            scores: list[float | None] = [None] * len(new)
            match = SequenceMatcher(a=[word for word, _ in words], b=new, autojunk=False)
            for a, b, size in match.get_matching_blocks():
                scores[b : b + size] = [score for _, score in words[a : a + size]]
            words = list(zip(new, scores, strict=True))
        text = revision.text
    last = next((r for r in reversed(segment.revisions) if r.undone_at is None), None)
    return Shown(
        start_ms=segment.start_ms,
        end_ms=segment.end_ms,
        text=text,
        unsure=[
            i
            for i, (_, score) in enumerate(words)
            if score is not None and score < settings.unsure_below
        ],
        corrected=text != segment.original_text,
        suggestion=last.text if last and last.kind == "suggested" else None,
    )


def carry_over(old: list[Segment], new: list[Segment]) -> None:
    """Keep people's corrections when a lecture is transcribed again.

    The same recording is cut at the same pauses, so a line is found again by its time.
    shortcut: a line whose time changed keeps its correction only in the old version. Match by
    text too if the cutting rules ever change.
    """
    by_time = {(s.start_ms, s.end_ms): confirmed(s) for s in old}
    for segment in new:
        segment.revisions = [
            SegmentRevision(
                user_id=r.user_id,
                text=r.text,
                kind=r.kind,
                made_by=r.made_by,
                created_at=r.created_at,
            )
            for r in by_time.get((segment.start_ms, segment.end_ms), [])
        ]
