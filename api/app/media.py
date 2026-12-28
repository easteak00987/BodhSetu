"""Everything that calls FFmpeg. Arguments are always a list, never a shell string."""

import json
import logging
import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

log = logging.getLogger(__name__)

type Progress = Callable[[float], None]

# Only these containers may be opened, and only from disk. Otherwise a playlist renamed to
# "lecture.mp4" could make FFmpeg open other files or web addresses.
SAFE_INPUT = [
    "-protocol_whitelist", "file",
    "-format_whitelist", "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mp3,wav",
]  # fmt: skip


class MediaError(Exception):
    """The message is shown to the student."""


@dataclass
class MediaInfo:
    container: str  # mov | matroska | mp3 | wav
    video: str | None  # codec
    pixels: str | None
    audio: str
    duration_ms: int | None  # some WebM recordings do not say

    @property
    def suffix(self) -> str | None:
        """File ending if browsers can play this as it is, otherwise None."""
        if self.container in ("mp3", "wav"):
            return "." + self.container
        if self.container == "mov" and self.audio in ("aac", "mp3"):
            if self.video is None:
                return ".m4a"
            if self.video == "h264" and self.pixels in ("yuv420p", "yuvj420p"):
                return ".mp4"
        if (
            self.container == "matroska"
            and self.duration_ms
            and self.audio in ("opus", "vorbis")
            and self.video in (None, "vp8", "vp9", "av1")
        ):
            return ".webm"
        return None


def probe(path: Path) -> MediaInfo:
    result = subprocess.run(
        ["ffprobe", "-v", "error", *SAFE_INPUT, "-show_format", "-show_streams"]
        + ["-of", "json", str(path)],
        capture_output=True,
        timeout=60,
    )
    if result.returncode:
        raise MediaError("This file is not a video or audio file we can open. Use MP4, MKV, WebM, "
                         "MP3, M4A or WAV.")  # fmt: skip
    data = json.loads(result.stdout)
    streams = data.get("streams", [])
    audio = next((s for s in streams if s["codec_type"] == "audio"), None)
    video = next(
        (
            s
            for s in streams
            if s["codec_type"] == "video" and not s.get("disposition", {}).get("attached_pic")
        ),
        None,
    )
    if audio is None:
        raise MediaError("This file has no sound track, so captions cannot be made from it.")
    seconds = data["format"].get("duration")
    return MediaInfo(
        container=data["format"]["format_name"].split(",")[0],
        video=video.get("codec_name", "unknown") if video else None,
        pixels=video.get("pix_fmt") if video else None,
        audio=audio.get("codec_name", "unknown"),
        duration_ms=round(float(seconds) * 1000) if seconds else None,
    )


def extract_audio(source: Path, out: Path, info: MediaInfo, on_progress: Progress) -> None:
    # aresample fills gaps and a late start with silence, so times match the video.
    args = ["-vn", "-map", "0:a:0", "-af", "aresample=16000:async=1:first_pts=0", "-ac", "1"]
    _ffmpeg(source, [*args, "-c:a", "pcm_s16le", str(out)], info, on_progress)


def make_playable(source: Path, out: Path, info: MediaInfo, on_progress: Progress) -> None:
    """Write an MP4 that browsers can play, copying the streams that are already fine."""
    args = ["-map", "0:a:0", "-c:a", "copy" if info.audio in ("aac", "mp3") else "aac"]
    if info.video:
        args += ["-map", "0:V:0"]
        if info.video == "h264" and info.pixels in ("yuv420p", "yuvj420p"):
            args += ["-c:v", "copy"]
        else:
            args += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p"]
            args += ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2"]
    _ffmpeg(source, [*args, "-movflags", "+faststart", str(out)], info, on_progress)


def _ffmpeg(source: Path, args: list[str], info: MediaInfo, on_progress: Progress) -> None:
    command = ["ffmpeg", "-nostdin", "-y", "-v", "error", "-progress", "pipe:1", *SAFE_INPUT]
    command += ["-i", str(source), *args]
    with subprocess.Popen(
        command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace"
    ) as process:
        assert process.stdout
        last = ""
        try:
            for line in process.stdout:
                key, _, value = line.strip().partition("=")
                if key == "out_time_us" and value.isdigit() and info.duration_ms:
                    on_progress(min(int(value) / 1000 / info.duration_ms, 1))
                elif "=" not in line:
                    last = line.strip()
        except BaseException:
            process.kill()
            raise
    if process.returncode:
        log.error("ffmpeg failed: %s", last)
        raise MediaError("This file could not be read to the end. It may be damaged. Try opening "
                         "it on your computer, or export it again as MP4.")  # fmt: skip
