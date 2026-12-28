<img src="assets/banner.png" alt="BodhSetu banner: lectures you can read, in Bangla and English. A sound wave turns into three timed lines of Bangla and English captions." width="100%">

<div align="center">

# BodhSetu (বোধ সেতু)

**Readable, synced captions for university lectures that mix Bangla and English, made for Deaf and hard-of-hearing students**

![Status: Phase 1 built](https://img.shields.io/badge/status-Phase%201%20built-2A71AB)
![Languages: Bangla and English](https://img.shields.io/badge/languages-Bangla%20and%20English-161616)
![Backend: FastAPI](https://img.shields.io/badge/backend-FastAPI-2A71AB)
![Web: Next.js](https://img.shields.io/badge/web-Next.js-161616)
![License: MIT](https://img.shields.io/badge/license-MIT-6B6B6B)

[**Run it**](#run-it-on-your-computer) &nbsp;|&nbsp; [Features](#all-features) &nbsp;|&nbsp; [Architecture](docs/architecture.md) &nbsp;|&nbsp; [Plan](docs/PLAN.md) &nbsp;|&nbsp; [Status](docs/STATUS.md) &nbsp;|&nbsp; [Credits](CREDITS.md)

</div>

**Phase 1 of 8 is built.** You can add a lecture, get captions, watch, read and export. Real captions have been tried only on a 9-second English clip with a computer voice, so we do not know yet how accurate they are on a lecture or in Bangla.

## In one minute

**The problem.** A student who cannot hear the teacher misses the lecture. Teachers in Bangladesh often mix Bangla and English in one sentence, and speech tools still make many mistakes in Bangla.

**What BodhSetu does.** The student adds a lecture file and gets large, synced captions, with a transcript that follows the video. Later phases add corrections, live classroom captions, translation, notes and questions.

**What is different.** It does not hide doubt. The original words are never overwritten, nothing needs hearing to be checked, and every AI answer will link to the moment the teacher said it.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 220, "nodeSpacing": 26, "rankSpacing": 46}}}%%
flowchart TB
    A["<b>Read</b><br/>captions, transcript,<br/>export"]
    B["<b>Trust</b><br/>uncertain words,<br/>course terms, corrections"]
    C["<b>Join live</b><br/>classroom captions,<br/>visual alerts"]
    D["<b>Learn</b><br/>translation, notes,<br/>questions, search"]
    R[("<b>One transcript</b><br/>the original is never changed")]
    A <--> R
    B <--> R
    C <--> R
    D <--> R
    classDef blue fill:#2A71AB,stroke:#2A71AB,color:#FFFFFF
    classDef pale fill:#E4F2FF,stroke:#4D93CF,color:#161616
    classDef gold fill:#F5A91F,stroke:#C98200,color:#161616
    class A blue
    class B,C,D pale
    class R gold
```

<sub>Dark blue is built. Pale blue is planned.</sub>

## The problem

| Fact | Figure |
|---|---:|
| People surveyed in Bangladesh who had disabling hearing loss, 2015 paper [[1]](CREDITS.md#references) | 9.6% |
| People in the world with disabling hearing loss [[2]](CREDITS.md#references) | 430 million |
| The same number expected by 2050 [[2]](CREDITS.md#references) | over 700 million |
| Word error rate of Whisper large-v3 on noisy Bangla YouTube speech, without extra training [[3]](CREDITS.md#references) | 65.8% |
| The same test after the noise was removed first [[3]](CREDITS.md#references) | 77.4% |

The last two rows explain two of our choices: we do not use plain Whisper, and we will not add noise removal unless our own test shows that it helps.

**A student can lose the lecture at four points:**

1. **In class.** The teacher turns to the board, and there is nothing left to read.
2. **At home.** The recording has no captions, or captions that fail on mixed speech.
3. **When checking.** "Listen again" does not help someone who cannot hear.
4. **Before the exam.** Without a text, there is nothing to search or revise from.

## How a pause becomes a caption time

This is the heart of Phase 1. The speech service returns good text but **no times** [[4]](CREDITS.md#references), and captions without times are useless. So we measure the times ourselves.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 420, "nodeSpacing": 30, "rankSpacing": 34}}}%%
flowchart TB
    F["<b>Lecture file</b><br/>MP4, MKV, WebM, MP3, M4A or WAV"]
    F --> L["<b>Measure loudness</b><br/>every 20 milliseconds"]
    L --> P["<b>Cut at the pauses</b><br/>pieces of up to 8 seconds, each with a measured start and end"]
    P --> T["<b>Speech to text</b><br/>8 pieces at a time, with a score for each token"]
    T --> S[("<b>Segments</b><br/>original text, measured time, word confidence")]
    S --> C["<b>Captions</b><br/>two lines of about 42 visible characters"]
    S --> X["<b>Transcript and export</b><br/>click a line to jump, SRT and VTT"]
    classDef blue fill:#2A71AB,stroke:#2A71AB,color:#FFFFFF
    classDef pale fill:#E4F2FF,stroke:#4D93CF,color:#161616
    classDef gold fill:#F5A91F,stroke:#C98200,color:#161616
    classDef dark fill:#161616,stroke:#161616,color:#FFFFFF
    class F pale
    class L,P,C,X blue
    class T dark
    class S gold
```

Speech that goes on without a pause is cut at its quietest moment, so nothing is thrown away.

## Main feature: captions a student can use

- **Below the video, not on it.** Slides often have text at the bottom. Captions get their own band, so they never cover it.
- **Set to your eyes.** Size, colours and line spacing can be changed and are remembered.
- **A transcript that follows.** The current line is marked by colour, weight and an arrow, never by colour alone. Click a line to jump there.
- **Works without a mouse.** Every control can be reached with the keyboard.
- **Correct Bangla.** `ক্ষ` counts as one character, because that is what the reader sees. Lines never break inside a word.
- **Your choice about the file.** Keep the video, or keep only the transcript.
- **Honest when it fails.** The student sees the reason and a retry button, and the file stays safe.

## All features

| Layer | Feature | What the student gets | Phase | Status |
|---|---|---|:---:|---|
| **Read** | Captions from a file | Synced captions for video and sound files | 1 | **Built** |
| | Player and transcript | Speed, seek, full screen, click to jump | 1 | **Built** |
| | Library and export | Lectures by course, SRT and VTT files | 1 | **Built** |
| **Trust** | Uncertain words | Words that may be wrong look different | 2 | Planned |
| | Course terms | Technical words the service should expect | 2 | Planned |
| | Corrections and review link | A classmate or teacher confirms a word | 2 | Planned |
| **Join live** | Classroom captions | Read along from a phone near the teacher | 3 | Planned |
| | Visual and vibration alerts | A flash for words such as "exam" or "quiz" | 3 | Planned |
| **Learn** | Translation | Bangla, English and Hindi beside the original | 4 | Planned |
| | Notes and questions | Every answer links to its moment in the lecture | 4 | Planned |
| | Search across lectures | Find where a topic was taught | 4 | Planned |
| | Slides, quizzes, assistant | Slides matched to speech, and revision | 6 | Planned |
| **Everywhere** | Accounts | Private lectures for each student | 5 | Planned |
| | YouTube, Drive, Chrome, Android | More ways to bring a lecture in | 7, 8 | Planned |

We will not make our own captions for YouTube videos, because its rules do not allow taking the sound [[5]](CREDITS.md#references). The plan is to show YouTube's own captions with notes beside them.

## Architecture

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 460, "nodeSpacing": 24, "rankSpacing": 32}}}%%
flowchart TB
    W["<b>Website: Next.js</b><br/>library, upload, player, transcript, caption settings"]
    A["<b>API: FastAPI</b><br/>uploads, lectures, captions, export"]
    R[("<b>PostgreSQL</b><br/>lectures, segments, jobs")]
    F[("<b>File storage</b><br/>videos and sound, on this computer")]
    J["<b>Worker</b><br/>extract, convert, cut, transcribe"]
    P["<b>Speech interface</b><br/>one contract for every service"]
    O["<b>OpenAI</b><br/>gpt-transcribe"]
    S["<b>Later</b><br/>Soniox, Sarvam, Deepgram"]
    W --> A
    A <--> R
    A --> F
    R -->|"next job"| J
    F --> J
    J -->|"segments"| R
    J --> P
    P --> O
    P -.-> S
    classDef blue fill:#2A71AB,stroke:#2A71AB,color:#FFFFFF
    classDef pale fill:#E4F2FF,stroke:#4D93CF,color:#161616
    classDef gold fill:#F5A91F,stroke:#C98200,color:#161616
    classDef dark fill:#161616,stroke:#161616,color:#FFFFFF
    class W,S pale
    class A,J,P blue
    class R,F gold
    class O dark
```

| Part | Tool | Why we chose it |
|---|---|---|
| Website | Next.js, TypeScript | One codebase for phone and computer |
| API and worker | Python, FastAPI | Same language as the audio work |
| Database and job list | PostgreSQL | Also hands out jobs, so no extra queue service is needed |
| Sound and video | FFmpeg | Reads every format we accept |
| Speech to text | OpenAI `gpt-transcribe` | Made for mixed languages, and accepts course terms as hints |
| Font | Noto Sans Bengali | Correct Bangla letters, stored with the app |
| Tests | pytest, Playwright, axe | Logic, real browser and accessibility |

More detail: [file to captions, database and failure handling](docs/architecture.md)

## The logic

Each result comes from a rule that anyone can check.

**1. Word confidence.** How sure was the service? A word is only as sure as its least sure token.

```math
\text{confidence} = e^{\,\min(\text{token log probability})} \qquad e^{-1.0} = 0.37
```

If the service sends no score, we store "missing". We never guess one.

**2. Caption time.** Speech that is too long for one caption is shown as several, which share its measured time by length.

```math
\text{end} = \text{start} + \text{duration} \times \frac{\text{characters shown so far}}{\text{all characters}} \qquad 1 + 8 \times \frac{60}{100} = 5.8\ \text{s}
```

These inner times are for display only. The lecture page says so.

**3. Word error rate.** How many words are wrong? Phase 0 will measure this on real lectures.

```math
\text{WER} = \frac{\text{wrong} + \text{missing} + \text{extra words}}{\text{words the teacher said}}
```

## Built, tested and not yet known

This is where each part stands today.

| Part | Built | Automatic tests | Tried on real lectures |
|---|:---:|:---:|:---:|
| Upload and file check | Yes | Yes | Not yet |
| Cutting at pauses | Yes | Yes, with generated sound | Not yet |
| OpenAI speech to text | Yes | Yes, with a stand-in for OpenAI | Not yet |
| Captions, player and transcript | Yes | Yes, in a real browser | Not yet |
| Word confidence | Saved, not shown | Yes | Not yet |
| Everything from Phase 2 on | Not yet | Not yet | Not yet |

**Measured on one PC, 28 December 2026, with demo captions:**

| Test | Result |
|---|---:|
| One-hour MKV file of 720 MB, from upload to captions | 51 seconds |
| Most memory used by the worker | 107 MB |
| Accessibility scan, light and dark, phone and desktop width | 0 problems |

The time does not include waiting for OpenAI. **Demo captions** are made-up text for tests, and the app shows a "DEMO DATA" banner when they are on.

## Run it on your computer

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), [Python](https://www.python.org/downloads/), [uv](https://docs.astral.sh/uv/), [Node.js](https://nodejs.org) and [FFmpeg](https://ffmpeg.org/download.html). These commands are for PowerShell on Windows.

**1. Get the code and make your settings file**, then open `.env` and add your OpenAI key.

```powershell
git clone https://github.com/easteak00987/BodhSetu.git
cd BodhSetu
Copy-Item .env.example .env
```

**2. Start everything**, then open http://localhost:3010.

```powershell
python scripts/dev.py
```

**3. Check everything** after a change.

```powershell
python scripts/check.py
```

OpenAI charges USD 0.0045 a minute for `gpt-transcribe` [[4]](CREDITS.md#references), about USD 0.27 for a one-hour lecture. To try the app for free with made-up captions, set `SPEECH_PROVIDER=fake` in `.env`.

<details>
<summary><b>What is in each folder</b></summary>

<br>

```text
api/        FastAPI app, worker, speech services, database changes, tests
web/        Next.js website and browser tests
scripts/    dev.py starts everything, check.py checks everything
docs/       plan, status and architecture
assets/     pictures for this page
```

</details>

## Roadmap

| Step | Goal |
|---|---|
| **Phase 1:** captions from a file | Built, waiting for the first real lecture |
| **Phase 0:** speech test | Measure accuracy on five real Bangla-English lectures |
| **Phase 2:** trust | Uncertain words, course terms, corrections, review link |
| **Phase 3:** live | Classroom captions and visual alerts |
| **Phase 4:** learning | Translation, notes, questions, search |
| **Phase 5:** first users | Accounts, privacy and deployment |
| **Phase 6:** deeper learning | Slides, quizzes and a lecture assistant |
| **Phase 7:** more sources | YouTube, Google Drive, Chrome extension |
| **Phase 8:** Android | An app for live captions and vibration alerts |

What finishes each phase: [docs/PLAN.md](docs/PLAN.md)

## Limits and responsible AI

**What it cannot do**

- Captions can be wrong and still look right. Until Phase 2, the app only gives a general warning.
- There is no word-by-word highlighting, because the current service gives no word times.
- It cannot promise good results when the teacher is far from the microphone.
- It has no accounts yet, so it answers only on your own computer.

**How we use AI with care**

- **The original stays.** The database itself refuses any change to the first transcript.
- **People confirm.** AI corrections will be suggestions until a person accepts them.
- **No false certainty.** We never promise 100% accuracy and never make up a score.
- **You know where the sound goes.** The upload form says that it is sent to OpenAI.

Privacy, and how to report a problem: [SECURITY.md](SECURITY.md)

## Who is behind it

**Easteak Ahmed**, a computer science student from Bangladesh, designs and builds BodhSetu. How to help: [CONTRIBUTING.md](CONTRIBUTING.md)

## References and credits

All sources, tools and picture credits are in [CREDITS.md](CREDITS.md).

**Use of AI.** AI tools helped with research, code, tests and this page. The owner chose the idea and the features.

**License.** [MIT](LICENSE)
