from dataclasses import dataclass

from app.captions import build_cues, paginate, to_srt, to_vtt
from app.text import normalise, visible_length

MIXED = "আজ আমরা Database Normalization নিয়ে আলোচনা করব।"


@dataclass
class Spoken:
    start_ms: int
    end_ms: int
    original_text: str


def test_visible_length_counts_what_a_reader_sees() -> None:
    assert visible_length("ক্ষ") == 1
    assert visible_length("ন্ত্র") == 1
    assert visible_length("কা") == 1
    assert visible_length("ক্ষমতা DB") == 6


def test_normalise_makes_two_spellings_equal() -> None:
    assert normalise("\u09a1\u09bc") == normalise("\u09dc")
    assert normalise("\u0995\u09c7\u09be") == "\u0995\u09cb"
    assert normalise("  a \n b ") == "a b"


def test_captions_have_two_short_lines_and_keep_every_word() -> None:
    text = " ".join([MIXED] * 5)
    pages = paginate(text)
    assert all(len(page) <= 2 for page in pages)
    assert all(visible_length(line) <= 42 for page in pages for line in page)
    assert " ".join(line for page in pages for line in page) == text
    sizes = [sum(map(visible_length, page)) for page in pages]
    assert min(sizes) > max(sizes) / 3  # no caption with one lonely word


def test_a_long_word_is_never_cut() -> None:
    word = "x" * 60
    assert paginate(f"see {word} now") == [["see", word], ["now"]]


def test_short_segment_keeps_its_measured_times() -> None:
    [cue] = build_cues([Spoken(1200, 4300, MIXED)])
    assert (cue.start_ms, cue.end_ms) == (1200, 4300)


def test_long_segment_shares_its_time_without_gaps() -> None:
    cues = build_cues([Spoken(1000, 9000, " ".join([MIXED] * 4)), Spoken(9100, 9300, "ok")])
    first = [cue for cue in cues if cue.segment == 0]
    assert first[0].start_ms == 1000 and first[-1].end_ms == 9000
    assert all(a.end_ms == b.start_ms for a, b in zip(first, first[1:], strict=False))
    assert cues[-1].end_ms == 10100  # a very short caption stays long enough to read


def test_exports() -> None:
    cues = build_cues([Spoken(3_661_005, 3_663_000, "a < b --> c & d")])
    assert to_srt(cues) == "1\n01:01:01,005 --> 01:01:03,000\na < b --> c & d\n\n"
    assert to_vtt(cues) == (
        "WEBVTT\n\n01:01:01.005 --> 01:01:03.000\na &lt; b --&gt; c &amp; d\n\n"
    )
