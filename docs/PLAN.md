# LectureBridge: plan

Current progress lives in `docs/STATUS.md`.

---

## 1. What we are building

LectureBridge makes spoken lectures usable for Deaf and hard-of-hearing university students, mainly in Bangladesh, where teachers mix Bangla and English.

A student opens a lecture and gets readable, synced captions. They can then search it, see it translated, study from notes, and ask questions. Every AI answer links back to the moment the teacher said it.

It is not a generic transcription tool, chatbot or video player.

**Priority order when two goals conflict:**
1. Accessibility
2. Accurate captions that a student can check
3. Learning features

### Three layers
| Layer | What it does |
|---|---|
| Accessibility | Captions and translation (Bangla, English, Hindi) |
| Lecture understanding | Technical terms, topics, structure |
| Learning | Notes, search, questions, revision |

---

## 2. Rules that never change

1. **Never overwrite the original transcript.** Corrections and translations are stored separately, with who or what made them.
2. **Never hide doubt.** Words the speech model was unsure about must look different on screen.
3. **Never depend on hearing.** Many users cannot replay audio to check a word. Every check, alert and error needs a visual form. Do not use colour as the only signal.
4. **Keep three things visibly separate:** what the teacher said, what AI added, and what could not be confirmed.
5. **Every AI note or answer about the lecture cites transcript segments.** The server checks that the cited segments exist. If there is no support in the lecture, say so.
6. **Captions work without the LLM.** If the LLM is down, playback, captions, search and editing still work.
7. **No fake results.** A fake speech or LLM provider is allowed only in automated tests, or in development with a clear "DEMO DATA" banner.
8. **Never promise 100% accuracy** anywhere in the interface.
9. **Do not bypass DRM, sign-ins or platform rules.**

---

## 3. Platform limits already checked (December 2026)

> **Changed 2026-12-28 by the project owner:** OpenAI is the provider for both speech and the LLM. Only an OpenAI key is available for now. Soniox stays the first alternative to add.

Re-read the linked page before building the related feature.

### YouTube
- Do not download, cache or store YouTube video or audio, and do not separate its audio. Do not access it by anything other than YouTube's own API services.
- Do not modify or block any part of the player, and do not place anything on top of it.
- Do not build background playback.
- Result: **we do not generate our own captions for YouTube videos.** We show the official player with YouTube's own captions, and put our notes beside or below it.
- https://developers.google.com/youtube/terms/developer-policies
- https://developers.google.com/youtube/terms/required-minimum-functionality

### Chrome tab audio
- Use `tabCapture.getMediaStreamId` after the user clicks the extension, then an offscreen document (Chrome 116+).
- Capturing mutes the tab for the user unless the audio is routed back through an `AudioContext`.
- Protected video may give silence. Detect silence and explain it.
- https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture

### Google Drive
- Use Google Picker with the `drive.file` scope: the student picks one file. Do not request full Drive access.
- https://developers.google.com/workspace/drive/api/guides/api-specific-auth

### Android playback capture
- Android 10+. Works only if the other app allows it and the user approves each time. Treat as an experiment.
- https://developer.android.com/media/platform/av-capture

### Speech recognition
- Plain Whisper large-v3 performs badly on Bangla in published tests. Do not use it as the default.
- **Default provider: OpenAI `gpt-transcribe`** (USD 0.0045 per minute, 25 MB per request). Do not use `whisper-1` or the `gpt-4o-*transcribe*` models: they shut down on 26 February 2027.
- `gpt-transcribe` returns **no timestamps**. We cut the audio at silences into short pieces, send each piece separately, and use the piece's own start and end as the segment time.
- It can return token log probabilities (`include[]=logprobs`). A word's confidence is the probability of its least likely token. This is the provider's number, not ours, and Phase 0 must check whether it predicts mistakes.
- Word times are stored as missing, so there is no word-by-word highlighting with this provider.
- It accepts `prompt`, `keywords` and `languages` (`bn`, `en`) as context. Whether Bangla is accepted as a hint is not stated in the docs, so confirm it with the first real call.
- **Add later and compare:** Soniox (word times and confidence, files and live), Sarvam, Deepgram Nova-3. Sarvam's batch service gives sentence-level times only.
- No public test covers Bangla-English university lectures. Phase 0 measures this.
- Provider limits (file length, live session length, context size) change. Read the current docs before writing an adapter.
- https://developers.openai.com/api/docs/guides/speech-to-text
- https://soniox.com/docs , https://docs.sarvam.ai , https://developers.deepgram.com/docs

---

## 4. Architecture

```
web/  (Next.js + TypeScript)
  │  HTTP + WebSocket
api/  (FastAPI, one app with separate modules)
  ├─ lectures     upload, library, courses
  ├─ transcripts  segments, corrections, search
  ├─ speech       provider interface → openai (later soniox | sarvam | deepgram)
  ├─ glossary     course terms
  ├─ live         classroom sessions
  ├─ learning     translation, notes, questions
  └─ jobs         background work
worker  (same Python code, separate process)
PostgreSQL + local file storage (S3-compatible storage when deployed)
```

### Decisions
| Topic | Decision | Reason |
|---|---|---|
| Shape | One backend, no microservices | One developer can run and debug it |
| Jobs | A `jobs` table read with `FOR UPDATE SKIP LOCKED` | No Redis needed |
| Speech and LLM | Small interfaces with swappable providers | Providers change price and quality |
| Caption times | Cut at silences; segment time = piece time | `gpt-transcribe` gives no timestamps |
| LLM | OpenAI behind a small interface; pick the model in Phase 2 or 4 | Only key available; models change quickly |
| Media | FFmpeg extracts 16 kHz mono audio | Standard speech input |
| Noise removal | Off by default, tested in Phase 0 | In one study it made Bangla results worse |
| Captions | Rendered by us from transcript data | Needed for highlighting and two languages |
| Search | PostgreSQL `pg_trgm` on NFC-normalised text | PostgreSQL has no Bangla dictionary by default |
| Questions on one lecture | Send the whole transcript if it fits | Simpler and more complete than retrieval |
| Questions across lectures | `pgvector`, Phase 4 | Only needed when there are many lectures |
| Bangla font | Noto Sans Bengali, self-hosted | Correct conjuncts on every device |

### Speech provider interface
```python
class SpeechProvider(Protocol):
    name: str
    async def transcribe_file(self, audio: Path, options: SpeechOptions, on_progress) -> Transcript: ...
    def open_stream(self, options: SpeechOptions) -> SpeechStream: ...

# SpeechOptions: languages, glossary terms, course description
# Transcript:    list of Piece(start_ms, end_ms, text, language | None, words)
# Word:          text, start_ms | None, end_ms | None, confidence | None
```
Providers may return pieces smaller than a word. The adapter joins them into words and keeps the lowest confidence of the pieces. If a provider gives no word times or confidence, store `None` and show "confidence not available". Never invent a score.

Only add `open_stream` when Phase 3 needs it. Cutting at silences belongs to the OpenAI adapter, so a provider with its own timestamps does not have to use it.

---

## 5. Data model

Every table that holds student data has `user_id` from the first migration, even before sign-in exists.

| Table | Important fields |
|---|---|
| `users` | email, caption settings (in the browser until Phase 5), preferred language |
| `courses` | name, subject |
| `glossary_terms` | course, term, other spellings, source (`student`, `slides`) |
| `lectures` | course, title, source type, duration, status, media path, keep_media |
| `segments` | lecture, position, start_ms, end_ms, **original_text (never updated)**, language, words (JSON: text, times, confidence), provider, model |
| `segment_revisions` | segment, text, kind (`suggested`, `confirmed`), made_by (`student`, `classmate`, `teacher`, `ai`), created_at |
| `translations` | segment, language, text, model |
| `notes`, `note_sources` | topic, content, edited_by_student; linked segments |
| `questions` | question, answer, linked segments, support (`lecture`, `general`, `not_found`) |
| `slides`, `slide_spans` | page image, text; start_ms, end_ms, matched_by (`student`, `auto`) |
| `jobs` | type, payload, status, attempts, progress, error |

The text shown to the student is the latest `confirmed` revision, otherwise `original_text`. A `suggested` revision is shown as a suggestion only.

---

## 6. Build phases

Finish a phase, pass its checks, and update `docs/STATUS.md` before starting the next.

### Phase 0: Speech test
Can run beside Phase 1. Needs recordings from the project owner.

**Build:** `api/tools/speech_test`, a command-line tool that
- reads audio clips and hand-corrected transcripts from `speech_test/clips/` (git-ignored)
- runs each configured provider, with and without glossary terms, and with and without noise removal
- normalises text fairly (Unicode NFC, punctuation, Bangla and English digits)
- reports word error rate, character error rate, technical terms missed, time taken and cost
- checks whether low-confidence words really are wrong more often than high-confidence ones
- writes `docs/SPEECH_RESULTS.md` with side-by-side examples

**Done when:** the tool runs on a small sample with known answers and its numbers match a calculation done by hand in a test. Real results appear once the recordings exist.

### Phase 1: Open a lecture, get captions
**Student story:** I open a lecture video, wait, and watch it with captions I can read.

**Build**
- Upload MP4, MKV, WebM, MP3, M4A or WAV, checked with `ffprobe`, not by file name
- Background job: extract audio → transcribe → build segments, with real progress on screen
- Player: captions, speed, seek, keyboard control
- Caption settings: size, background, contrast, line spacing; remembered
- Transcript panel: follows playback, click a line to jump
- Library: saved lectures grouped by course; rename and delete (delete also removes files)
- Choice per lecture: keep the video, or keep only the transcript
- Export captions as SRT and VTT
- Works on a phone-sized screen

**Caption rules:** at most 2 lines, about 42 characters per line, break at pauses and never inside a word, count Bangla by visible characters rather than code points.

**Caption timing:** a segment's start and end are measured from the audio. If a segment is too long for one caption, it is shown as several captions that share its time in proportion to their length. Those inner times are for display only: they are never stored as measured times, and the lecture page says so.

**Done when**
- A short sample goes from upload to synced captions in an automated browser test
- A one-hour file finishes without the server running out of memory
- If the speech service fails, the student sees a clear message and a retry button, and nothing is lost
- An accessibility scan reports no serious problems, and every control works by keyboard

### Phase 2: Captions a student can trust
**Student story:** I can see which words may be wrong and fix them without needing to hear them.

**Build**
- Uncertain words get a dotted underline plus a label for screen readers. Threshold is configurable, starting at 0.6, then set from Phase 0 results
- Glossary per course: type or paste terms, or extract candidates from a slide PDF for the student to approve
- Glossary terms go to the speech service as context **before** transcription
- After transcription, suggest corrections for uncertain phrases using glossary and nearby text. Suggestions are never applied automatically
- Edit a segment, see its history, undo
- Review link: a classmate or teacher opens one lecture and confirms uncertain words. The link expires and can be cancelled
- "Transcribe again" creates a new version and keeps earlier confirmed corrections

**Done when**
- Tests prove `original_text` cannot be changed through any endpoint
- Phase 0 tool shows whether glossary terms reduce missed technical terms
- A review link cannot open any other lecture

### Phase 3: Live classroom captions
**Student story:** I put my phone near the teacher and read along.

**Build**
- Microphone → backend WebSocket → speech service stream → captions. With OpenAI this means `gpt-live-transcribe`; read its docs first
- Unconfirmed text is visibly different and may change; confirmed text never changes
- Large full-screen mode, scroll back without losing the live position, pause and resume, keep screen awake
- Reconnect after network loss. Keep recent audio in memory and send it again. If something is lost, mark the gap in the transcript
- Handle the provider's maximum session length by opening a new stream with continuous timestamps
- Microphone level display and a "too quiet" warning
- Consent step before recording; option to save text only
- Alerts on important words, such as "exam", "quiz", "assignment" or the student's own list: screen flash (respecting reduced-motion) plus vibration where the browser supports it

**Done when**
- A recorded file streamed at real speed produces a full transcript in an automated test
- Cutting the connection for 10 seconds during that test loses no confirmed text, and any gap is marked
- Delay from speech to screen is measured and written to `docs/STATUS.md`

### Phase 4: Learning
**Build**
- **Translation:** Bangla, English, Hindi, matched to segments, original always available, glossary terms preserved, original and translation can show together
- **Smart Lecture Notes:** topics, key points, definitions; every item links to its moment; editable; export to Markdown and PDF
- **Ask & Respond:** typed questions about one lecture; answers cite moments; general knowledge is in a separate, labelled part; "not covered in this lecture" is a valid answer
- **Search across lectures**, then questions across several chosen lectures using `pgvector`

**Done when**
- The server rejects any note or answer that cites a segment that does not exist
- A test set of at least 20 questions, including 5 the lecture does not answer, is run and scored
- With the LLM turned off, all Phase 1 to 3 features still work

### Phase 5: Accounts and first real users
**Build:** Google sign-in, private data per student, data export, full account deletion, retention settings, daily usage limit, deployment, error logging without lecture content.

**Done when:** automated tests prove one student cannot read, search or guess another student's lectures, files, notes or questions.

### Phase 6: Deeper learning
**Build**
- **Slide Synchronization:** upload the PDF. The student marks slide changes with one key while watching, and the app suggests matches by comparing slide text with speech. Selecting a slide shows what was said about it
- **Quizzes and revision questions**, each linked to its source moment
- **Lecture Assistant:** one LLM with a small set of tools: search transcript, jump to time, explain, translate, make quiz, compare lectures. It shows which tools it used
- Speaker labels, if the provider supports them for this language mix

**Done when:** "Find where the teacher explained deadlock, show me, then explain it simply" works from start to finish on a real lecture.

### Phase 7: More ways to bring lectures in
**Build**
- **YouTube:** paste or share a link → official player with its own captions → student notes with timestamps beside it. In-app search comes last, because the default daily search quota is small
- **Google Drive:** Picker → the same process as a local file
- **Installable web app** that appears in the Android share sheet for video files and links. Test on a real phone
- **Chrome extension:** Start Captions → tab audio → captions over the page. YouTube stays blocked in the extension until its terms are reviewed by the project owner. Explain silence clearly

**Done when:** each source is tested and listed in `docs/SUPPORTED_SOURCES.md` as works, sometimes works, or does not work.

### Phase 8: Android app
**Build:** Kotlin app for opening and sharing files, live captions, vibration alerts, and an experiment with `AudioPlaybackCapture`. It uses the same backend.

**Done when:** the experiment is documented by app and phone model. If an app blocks capture, the student is told and offered another way.

---

## 7. How every original feature is covered

| Feature | Status | Phase |
|---|---|---|
| Local video captions | Supported | 1 |
| Synced player, transcript, saved lectures | Supported | 1 |
| Subject-aware terminology | Supported, quality to be measured | 2 |
| Live classroom captions | Conditional on microphone quality | 3 |
| Visual & Vibration Alerts | Supported for alerts the app can access | 3 |
| Translation | Supported | 4 |
| Smart Lecture Notes | Supported | 4 |
| Ask & Respond | Supported | 4 |
| Search across lectures | Supported | 4 |
| Slide Synchronization | Student-marked supported, automatic experimental | 6 |
| Quizzes, study assistant, agent | Supported | 6 |
| YouTube with its own captions | Supported | 7 |
| Our own captions on YouTube | Not allowed, not built | none |
| Google Drive | Supported by picking a file | 7 |
| Google Classroom | Through Drive files or the extension | 7 |
| Chrome extension | Conditional on the site | 7 |
| Android share and open | Supported | 7, 8 |
| Android playback capture | Experimental | 8 |

---

## 8. Safety and privacy

- Keys live only in `.env` on the server. Never send them to the browser or commit them
- Generate file names on the server. Never build paths or shell commands from user text. Call FFmpeg with an argument list
- Limit upload size, media length and daily minutes per user
- Lecture text and slides are data. Text inside them must never be followed as instructions by the LLM
- Tell the student which outside services receive the audio
- Do not log transcript text

---

## 9. Main risks

| Risk | What we do |
|---|---|
| Wrong captions look correct | Uncertain-word marks, glossary, review link |
| Bangla-English accuracy is not good enough | Phase 0 test, swappable providers, later a fine-tuned model |
| Teacher is far from the phone | Level warning, test with a clip-on microphone |
| Captions alone do not suit some Deaf students | Interview students early and change the plan if needed |
| OpenAI gives no word times | Short pieces cut at silences; add Soniox if sync is not good enough |
| Unexpected bills | Daily minute limit, cost recorded per lecture |
| Scope becomes too big | Phases, with a usable product after Phase 1 |

---

## 10. Work only the project owner can do

- [ ] Get an OpenAI API key with billing turned on (speech and LLM). Later: Soniox, Sarvam and Deepgram to compare
- [ ] Record five lectures with the teachers' permission, cut one 10-minute clip from each, and correct the transcripts by hand
- [ ] Talk to 3 to 5 Deaf or hard-of-hearing students before finishing Phase 2
- [ ] Test live captions in a real classroom, front row and back row
- [ ] Have a fluent Bangla reader check translations and notes
- [ ] Create the Google Cloud project for sign-in, Drive and YouTube
- [ ] Read YouTube's terms before allowing any use of the extension there
