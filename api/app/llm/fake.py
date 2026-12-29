"""Made-up suggestions for tests and the DEMO DATA banner."""

from app.llm.base import Fix, UnsureLine


class FakeLLM:
    async def suggest_fixes(
        self, lines: list[UnsureLine], terms: list[str], about: str
    ) -> list[Fix]:
        return [Fix(line.number, word, "উদাহরণ") for line in lines for word in line.unsure[:1]]
