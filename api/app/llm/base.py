from dataclasses import dataclass
from typing import Protocol


class LLMError(Exception):
    """The message is shown to the student, so keep it clear and free of secrets."""


@dataclass
class UnsureLine:
    number: int
    text: str
    unsure: list[str]
    before: str
    after: str


@dataclass
class Fix:
    line: int
    wrong: str
    right: str


class LanguageModel(Protocol):
    async def suggest_fixes(
        self, lines: list[UnsureLine], terms: list[str], about: str
    ) -> list[Fix]:
        """The caller checks every fix. Never trust one."""
        ...
