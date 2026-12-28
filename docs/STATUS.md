# Status

**Now:** Phase 1 is built and passes its checks with demo captions. The OpenAI key works: a 9-second computer-voice clip in English got correct captions. **No real lecture and no Bangla speech has been tried yet.**

**Next:** 1) try one real lecture clip under 2 minutes, 2) Phase 0 (speech test).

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
| Price of `gpt-transcribe` | USD 0.0045 a minute, about 0.27 an hour |
| First real OpenAI call (2026-12-29): 9.3 s clip, English computer voice, 2 pieces | 3.6 s, 7 s billed, every word correct, `bn` accepted as a language hint, word confidence returned |

## Not tested
- Real captions on a lecture or on Bangla speech. Unknown: caption quality, speed on a long file, and whether low confidence means a wrong word
- Cutting on real classroom sound. Tests use generated tones and noise
- A real phone, a screen reader used by a person, and browsers other than Brave

## Known limits
- No word times with OpenAI, so no word-by-word highlighting. Long stretches of speech share their time between captions
- A failed lecture starts again from the beginning on retry, so its earlier requests are paid twice
- On a narrow phone a caption can need three lines at Medium size
- Word confidence is saved but not shown yet (Phase 2). Until then the page only says that some words may be wrong
- No sign-in and no daily limit yet (Phase 5). The app only answers on this computer

## Choices made
- The name is BodhSetu for now (it was LectureBridge) and may change. The local database keeps the name `lecturebridge`, so existing lectures are not lost
- Colours: `palette.mjs Fresco --mode both` from the `oxfords` skill, in `web/src/app/tokens.css`. The theme follows the system
- One font, Noto Sans Bengali, for both scripts, so mixed lines sit on one baseline
- Caption settings are in the browser, not in `users`, until accounts exist
- Later tables and modules are created in the phase that needs them
