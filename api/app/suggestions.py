"""Find lines with unsure words and suggest corrections. A person must accept each one."""

import regex

from app.corrections import Shown, show
from app.llm.base import Fix, LanguageModel, UnsureLine
from app.models import GlossaryTerm, Lecture, SegmentRevision
from app.text import normalise

LINES_AT_ONCE = 60  # keeps one press short and cheap; press again for the rest
MAX_FIX = 120
LETTER = r"[\w\p{M}]"  # Bangla vowel signs are marks, and belong to their word


def _apply(shown: Shown, wrong: str, right: str) -> str | None:
    """The corrected line, or None if the fix does not touch an unsure word in this line."""
    wrong, right = normalise(wrong), normalise(right)
    if not wrong or not right or wrong == right or len(right) > MAX_FIX:
        return None
    match = regex.search(rf"(?<!{LETTER}){regex.escape(wrong)}(?!{LETTER})", shown.text)
    if match is None:
        return None
    first = len(shown.text[: match.start()].split())
    if match.start() and not shown.text[match.start() - 1].isspace():
        first -= 1
    if not set(range(first, first + len(wrong.split()))) & set(shown.unsure):
        return None
    return shown.text[: match.start()] + right + shown.text[match.end() :]


def _from_course_words(shown: Shown, terms: list[GlossaryTerm]) -> str | None:
    for term in terms:
        for spelling in term.other_spellings:
            if text := _apply(shown, spelling, term.term):
                return text
    return None


def waiting(lecture: Lecture) -> list[tuple[int, Shown]]:
    """Lines with unsure words that never had a suggestion. A refused one is not asked again."""
    return [
        (i, shown)
        for i, segment in enumerate(lecture.segments)
        if not any(r.kind == "suggested" for r in segment.revisions)
        and (shown := show(segment)).unsure
    ][:LINES_AT_ONCE]


async def find(lecture: Lecture, llm: LanguageModel | None) -> dict[int, str]:
    """Suggested text by position in lecture.segments."""
    terms = lecture.course.terms if lecture.course else []
    found: dict[int, str] = {}
    ask: dict[int, Shown] = {}
    for i, shown in waiting(lecture):
        if text := _from_course_words(shown, terms):
            found[i] = text
        else:
            ask[i] = shown
    if not ask or llm is None:
        return found

    texts = [show(segment).text for segment in lecture.segments]
    lines = [
        UnsureLine(
            number=i,
            text=shown.text,
            unsure=[shown.text.split()[n] for n in shown.unsure],
            before=texts[i - 1] if i else "",
            after=texts[i + 1] if i + 1 < len(texts) else "",
        )
        for i, shown in ask.items()
    ]
    about = f"{lecture.course.name if lecture.course else ''}: {lecture.title}"
    fixes: list[Fix] = await llm.suggest_fixes(lines, [term.term for term in terms], about)
    for fix in fixes:
        if fix.line in ask and fix.line not in found:
            if text := _apply(ask[fix.line], fix.wrong, fix.right):
                found[fix.line] = text
    return found


def as_revision(lecture: Lecture, i: int, text: str) -> SegmentRevision:
    return SegmentRevision(
        user_id=lecture.user_id,
        segment_id=lecture.segments[i].id,
        text=text,
        kind="suggested",
        made_by="ai",
    )
