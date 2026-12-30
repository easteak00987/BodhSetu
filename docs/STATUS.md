# Status

**Now:** the new front end and Phase 2 are built and pass their checks with demo captions. **No real lecture and no Bangla speech has been tried yet.**

**Next:** 1) try one real lecture clip under 2 minutes, 2) Phase 0 (speech test, with and without course words), 3) Phase 3 (live captions).

## Front end: done
- Home page with its own idea, "sound has a readable side": a 3D ribbon (three.js) that turns from sound to words, letters as tall as the voice, a doubtful word that hangs loose, an eye chart that sets the caption size, and a paragraph whose words can be pressed. The first version (a bridge) was replaced on 30 December 2026. Also: privacy and terms pages, light and dark theme, phone layout
- The library moved from `/` to `/library`
- Changing the theme opens like a voice: bars of sound rise from the button and become the new theme. With reduced motion it changes at once
- The seek bar shows what was said at the place under the pointer or finger, and an orange dot over each doubtful line. Not yet read out by a screen reader; the transcript has the same words
- Corrected words turn over, the transcript highlight glides, dialogs grow from the button that opened them, and the tick is drawn when captions become ready

## Phase 2: done
- Doubtful words get a dotted line in captions and transcript, with a label for screen readers. Limit: `UNSURE_BELOW`, starting at 0.6
- Correct a line, say that it is right, see its history, undo
- Course words: typed, with common wrong spellings, or chosen from a slide PDF. Sent to the speech service as hints
- Suggested corrections from course words and `gpt-6-luna`, never applied without a person. `LLM_MODEL=` turns the model off
- Review link for a classmate or teacher: 1, 7 or 30 days, can be cancelled, opens one lecture only
- Transcribe again as a new version that keeps corrections

**Not done from the plan:** the Phase 0 tool does not exist yet, so nobody has measured whether course words reduce missed terms.

## Phase 1: done
- Upload MP4, MKV, WebM, MP3, M4A, WAV. `ffprobe` checks the content, not the file name. Files browsers cannot play are converted to MP4
- Background worker with a `jobs` table: progress on screen, retry, and recovery if the worker stops
- `gpt-transcribe` adapter: cuts at silences, 8 requests at a time, keeps each piece's measured time and the word confidence OpenAI returns
- Player with captions below the video (slides stay visible), speed, seek, keyboard, full screen
- Caption size, colours and line spacing, remembered in the browser
- Transcript that follows playback; click a line to jump
- Library by course, rename, delete with files, keep the video or only the transcript, SRT and VTT
- A database trigger refuses any change to `segments.original_text`

## Measured (2026-12-28, owner's PC)
| What | Result |
|---|---|
| One-hour MKV, 720 MB, needs conversion, demo captions | upload 2.7 s, processing 48 s |
| Peak memory during that | API 94 MB, worker 107 MB |
| Accessibility scan (axe), light and dark, 1440 and 360 px wide | 0 problems |
| Tests (2026-12-30) | 54 API, 13 in the browser, all pass |
| One real suggestion request (2026-12-30), 2 made-up lines | "normal station" became "Normalization"; the correct line was left alone |
| `npm audit` and `pip-audit` (2026-12-30) | 0 known problems |
| Price of `gpt-transcribe` | USD 0.0045 a minute, about 0.27 an hour |
| First real OpenAI call (2026-12-29): 9.3 s clip, English computer voice, 2 pieces | 3.6 s, 7 s billed, every word correct, `bn` accepted as a language hint, word confidence returned |

## Not tested
- Real captions on a lecture or on Bangla speech. Unknown: caption quality, speed on a long file, and whether low confidence means a wrong word
- Cutting on real classroom sound. Tests use generated tones and noise
- How smooth the 3D home page is on a slow phone
- A real phone, a screen reader used by a person, and browsers other than Brave

## Known limits
- No word times with OpenAI, so no word-by-word highlighting. Long stretches of speech share their time between captions
- A failed lecture starts again from the beginning on retry, so its earlier requests are paid twice
- On a narrow phone a caption can need three lines at Medium size
- A review link opens only on this computer until the app is deployed. Do not deploy before Phase 5: there are no accounts, so anyone who finds the site could open the library
- Up to 100 course words, and up to 60 doubtful lines for each press of "Suggest corrections"
- Words are found only in slides with real English text, not in pictures or Bangla
- A correction follows to a new version only if the line has the same start and end time
- A lecture's older transcript versions are kept but cannot be opened in the app yet
- No sign-in and no daily limit yet (Phase 5). The app only answers on this computer

## Choices made
- The name is BodhSetu for now (it was LectureBridge) and may change. The local database keeps the name `lecturebridge`, so existing lectures are not lost
- Two colours, blue for words `#1f3fe0` and orange for sound `#ff6a3d`, in `web/src/app/tokens.css`. The theme follows the system until the student changes it
- Noto Sans Bengali for text in both scripts, so mixed lines sit on one baseline. Anek Bangla for headings
- `gpt-6-luna` for suggestions: the cheapest current OpenAI text model, and enough for one-word fixes in the one test made
- `pypdf` was added to read slide PDFs
- Caption settings are in the browser, not in `users`, until accounts exist
- Later tables and modules are created in the phase that needs them
