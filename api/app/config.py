from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    database_url: str = (
        "postgresql+psycopg://lecturebridge:lecturebridge@127.0.0.1:5433/lecturebridge"
    )
    storage_dir: Path = ROOT / "storage"
    web_origin: str = "http://localhost:3010"
    speech_provider: Literal["openai", "fake"] = "openai"
    openai_api_key: str = ""
    max_upload_mb: int = 4096
    max_lecture_minutes: int = 240

    @model_validator(mode="after")
    def no_fake_in_production(self) -> "Settings":
        if self.speech_provider == "fake" and self.app_env == "production":
            raise ValueError("The fake speech provider is not allowed in production")
        return self


settings = Settings()
