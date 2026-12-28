from app.config import settings
from app.speech.base import SpeechProvider


def get_provider() -> SpeechProvider:
    if settings.speech_provider == "fake":
        from app.speech.fake import FakeSpeech

        return FakeSpeech()
    from app.speech.openai_provider import OpenAISpeech

    return OpenAISpeech(settings.openai_api_key)
