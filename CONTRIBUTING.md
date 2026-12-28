# How we work

## Making a change

1. Read [docs/STATUS.md](docs/STATUS.md), then the current phase in [docs/PLAN.md](docs/PLAN.md). The plan decides the scope.
2. Create a short branch from `main` and change one thing at a time.
3. Run `python scripts/check.py`. A change is finished only when everything passes.
4. Open a pull request with a short, clear description.

## Rules the code must protect

- The original transcript is never changed. The database refuses it.
- Scores, times and transcripts are never made up. Missing data is shown as missing.
- Nothing may need hearing to be understood or checked.
- Captions must work when the language model is off.

## Writing rules

- Use simple, clear English and short sentences.
- Every fact needs a source in [CREDITS.md](CREDITS.md).
- Mark demo data as demo and targets as targets.
- When a feature, number or screen changes, update the README and the docs in the same change.
- Give every image alt text.

## Never add

Keys, passwords, real lecture recordings, transcripts of real people, or students' personal data.
