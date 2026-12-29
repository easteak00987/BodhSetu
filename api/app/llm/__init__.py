from app.config import settings
from app.llm.base import LanguageModel


def get_llm() -> LanguageModel | None:
    """None when the language model is turned off. Every other feature must work without it."""
    if settings.speech_provider == "fake":
        from app.llm.fake import FakeLLM

        return FakeLLM()
    if not settings.llm_model or not settings.openai_api_key:
        return None
    from app.llm.openai_llm import OpenAILLM

    return OpenAILLM(settings.openai_api_key, settings.llm_model)
