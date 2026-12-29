"""Find words worth adding to a course from its slides. The student approves each one."""

import re
from collections import Counter
from io import BytesIO

from pypdf import PdfReader

from app.text import normalise

MAX_PAGES = 200
MAX_WORDS = 60

# Names of ideas on English slides: "Third Normal Form", "SQL", "NoSQL".
PHRASE = re.compile(r"[A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*(?: (?:of |and )?[A-Z][A-Za-z0-9]+){1,3}")
SHORT = re.compile(r"\b(?=\w*[A-Z])(?:[A-Z0-9]{2,8}|[A-Z][a-z]+[A-Z]\w+)\b")
SINGLE = re.compile(r"\b[A-Za-z][a-z]{6,}\b")
COMMON = set(
    "another because between chapter contents different example examples following however "
    "important introduction lecture question questions reference references section several "
    "slide slides student students summary teacher therefore through university without".split()
)


class SlidesError(Exception):
    """The message is shown to the student."""


def read_text(data: bytes) -> list[str]:
    try:
        pages = PdfReader(BytesIO(data)).pages
        lines = [
            line for page in pages[:MAX_PAGES] for line in (page.extract_text() or "").splitlines()
        ]
    except Exception as error:  # a broken PDF can fail in any part of the reader
        raise SlidesError("This PDF could not be read. Try exporting it again.") from error
    if not any(line.strip() for line in lines):
        raise SlidesError("No text was found. These slides may be pictures of text.")
    return [normalise(line) for line in lines]


def candidates(lines: list[str]) -> list[str]:
    """Most used first. A long word must appear twice, so one-off prose does not fill the list."""
    count: Counter[str] = Counter()
    for line in lines:
        count.update(match for match in PHRASE.findall(line))
        count.update(match for match in SHORT.findall(line) if not match.isdigit())
        count.update(word.lower() for word in SINGLE.findall(line) if word.lower() not in COMMON)
    seen: set[str] = set()
    found = []
    for word, times in count.most_common():
        single = word.islower()
        if (single and times < 2) or word.lower() in seen or word.lower() in COMMON:
            continue
        seen.add(word.lower())
        found.append(word)
    return found[:MAX_WORDS]
