# Architecture

> **Status:** Phases 1 and 2 are running. Parts marked "later" are planned in [PLAN.md](PLAN.md).

## Folders

| Folder | What is inside |
|---|---|
| `api/app/` | The API, the worker, the database models and the caption rules |
| `api/app/speech/` | Speech services behind one interface, and the silence cutter |
| `api/app/llm/` | The language model behind one interface. It can be turned off |
| `api/migrations/` | Database changes, in order |
| `api/tests/` | API, worker, cutter and caption tests |
| `web/src/` | The website: home page, library, player, transcript, corrections, review page |
| `web/e2e/` | Browser, keyboard and accessibility tests |
| `scripts/` | `dev.py` starts everything, `check.py` checks everything |
| `docs/` | Plan, status and this page |

## From file to captions

```mermaid
sequenceDiagram
    actor S as Student
    participant W as Website
    participant A as API
    participant D as Database
    participant J as Worker
    participant O as OpenAI
    S->>W: Choose a file, title and course
    W->>A: Send the file
    A->>A: Check what the file really is
    A->>D: Save the lecture and a job
    J->>D: Take the job
    J->>J: Extract the sound, cut it at pauses
    loop Up to 8 pieces at a time
        J->>O: One short piece
        O-->>J: Text and token scores
    end
    J->>D: Save every segment in one step
    W->>A: Ask for progress until it is ready
    A-->>S: Captions, transcript and video
```

## Database today

```mermaid
erDiagram
    users ||--o{ courses : has
    users ||--o{ lectures : owns
    courses ||--o{ lectures : groups
    lectures ||--|| jobs : "is made by"
    lectures ||--o{ segments : contains
    courses ||--o{ glossary_terms : "expects"
    segments ||--o{ segment_revisions : "is corrected by"
    lectures ||--o{ review_links : "is shared by"
    lectures {
        uuid id
        string title
        string status
        int duration_ms
        bool keep_media
        int version "of the transcript shown"
    }
    glossary_terms {
        string term
        json other_spellings
        string source "student or slides"
    }
    segment_revisions {
        string text
        string kind "suggested or confirmed"
        string made_by "student, classmate, teacher or ai"
        datetime undone_at
    }
    review_links {
        string token_hash "the token is not stored"
        string role
        datetime expires_at
        datetime cancelled_at
    }
    segments {
        int version
        int position
        int start_ms
        int end_ms
        string original_text "never changes"
        json words "text and confidence"
    }
    jobs {
        string status
        string stage
        float progress
        string error
    }
```

## How a correction works

- `segments.original_text` is never changed. A database trigger refuses it.
- The shown text is the latest confirmed revision that was not undone, or else the original. Captions, SRT and VTT use the same rule (`api/app/corrections.py`).
- After a correction, words that did not change keep their doubt. Saving a line without changing it means "this line is right" and clears the doubt.
- A suggestion comes from the course words first (a known wrong spelling), then from the language model. The server drops any suggestion that does not replace a doubtful word in that line. None is applied without a person.
- "Transcribe again" adds a new version. Corrections move to the new line with the same start and end time. The old version stays in the database.

## Review links

The link holds a random 256-bit token. Only its SHA-256 hash is stored, so the link cannot be read back. Every request checks that the link has not ended or been cancelled, and that the line belongs to its one lecture. A reviewer can read and correct, but cannot delete, rename, share or see the history.

Translations, notes, questions and slides get their own tables in later phases.

## When something goes wrong

| Problem | What happens |
|---|---|
| The speech service fails | The file is kept, the reason is shown, and the student can retry |
| The worker stops halfway | Its job has a heartbeat. After 60 seconds without one, the job is taken again, at most three times |
| A lecture is deleted during work | The worker notices, stops and removes the files |
| A file only pretends to be a video | `ffprobe` reads the content and the upload is refused with a reason |
| "Transcribe again" fails | The earlier captions stay, with a message |
| The language model is off or fails | Only suggestions stop. Everything else works |
| A browser cannot play the format | The worker converts it to MP4 |

## Changing the speech service

Every service implements `SpeechProvider` in `api/app/speech/base.py` and returns pieces with a start, an end, a text and words. The rest of the app does not know which service was used. Cutting at silences belongs to the OpenAI adapter, because `gpt-transcribe` returns no times. A service that returns its own times does not need it.
