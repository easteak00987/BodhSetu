# LectureBridge

Lecture captions and study tools for Deaf and hard-of-hearing students in Bangladesh. Lectures mix Bangla and English.

- Read `docs/STATUS.md` first, then the current phase in `docs/PLAN.md`.
- `docs/PLAN.md` decides scope. If the code and the plan disagree, or a platform rule has changed, stop and tell me.

### Commands
- Everything: `python scripts/check.py` (lint, types, tests, web build). Nothing is done until this passes.
- Start the app: `python scripts/dev.py`, then open http://localhost:3010 (API on 8010, database on 5433)
- One API test: `cd api; uv run pytest tests/test_cutting.py -k name`
- Browser test: `cd web; npm run e2e`
- New migration: `cd api; uv run alembic revision -m "name"`; apply: `uv run alembic upgrade head`

### Product rules the code must protect
- `segments.original_text` is never updated. Corrections go in `segment_revisions`.
- AI corrections are suggestions until a person confirms them.
- Never invent confidence scores, timestamps, transcripts or answers. Missing data is shown as missing.
- AI notes and answers must cite existing segment IDs, checked on the server.
- Captions, playback, search and editing must work with the LLM turned off.
- Users may not be able to hear. No feature may need audio to be understood or checked.
- Speech and the LLM use OpenAI (`gpt-transcribe`, never `whisper-1`). Keep the speech provider swappable: nothing outside `app/speech` may know which provider is used.
- Fake providers are for tests only, or development with a visible "DEMO DATA" banner.
- Do not download, extract or caption YouTube audio, and do not cover the YouTube player.

### Working rules
- Work on one phase at a time. When I say "next", continue from `docs/STATUS.md`. Give me one task or question at a time.
- Read the provider's current official docs before writing or changing an adapter. Do not rely on memory for API fields, models or limits.
- Use automated tests with a fake provider. Real API calls cost money, so ask before running them on more than 2 minutes of audio.
- Commit locally after each working step. Do not push, deploy, or create paid resources without asking.
- I use Windows. Commands and scripts must run in PowerShell.
- Never read or print `.env`. Keep `.env.example` up to date instead.
- Ask before adding a service, a framework or a database that is not in the plan.

### Bangla text
- Normalise to Unicode NFC before saving, comparing or searching.
- Count and cut by visible characters (grapheme clusters), never by code points.
- Test with conjuncts and mixed text, for example: `আজ আমরা Database Normalization নিয়ে আলোচনা করব।`

### When you finish a piece of work
1. Run the check command and show the result.
2. Update `docs/STATUS.md`: done, not done, measured numbers, known problems. If features, UI or numbers changed, update `README.md` and `docs/architecture.md` too (screenshots only once the front end is finished).
3. Tell me in simple English what you built, how it works, and what I should test myself. I need to be able to explain this project in an interview.
4. Say clearly what you did not test.
