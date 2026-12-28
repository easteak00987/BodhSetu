# Architecture

> **Status:** Phase 1 is running. Parts marked "later" are planned in [PLAN.md](PLAN.md).

## Folders

| Folder | What is inside |
|---|---|
| `api/app/` | The API, the worker, the database models and the caption rules |
| `api/app/speech/` | Speech services behind one interface, and the silence cutter |
| `api/migrations/` | Database changes, in order |
| `api/tests/` | API, worker, cutter and caption tests |
| `web/src/` | The website: library, upload, player, transcript |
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
    lectures {
        uuid id
        string title
        string status
        int duration_ms
        bool keep_media
    }
    segments {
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

Corrections, translations, notes, questions and slides get their own tables in later phases.

## When something goes wrong

| Problem | What happens |
|---|---|
| The speech service fails | The file is kept, the reason is shown, and the student can retry |
| The worker stops halfway | Its job has a heartbeat. After 60 seconds without one, the job is taken again, at most three times |
| A lecture is deleted during work | The worker notices, stops and removes the files |
| A file only pretends to be a video | `ffprobe` reads the content and the upload is refused with a reason |
| A browser cannot play the format | The worker converts it to MP4 |

## Changing the speech service

Every service implements `SpeechProvider` in `api/app/speech/base.py` and returns pieces with a start, an end, a text and words. The rest of the app does not know which service was used. Cutting at silences belongs to the OpenAI adapter, because `gpt-transcribe` returns no times. A service that returns its own times does not need it.
