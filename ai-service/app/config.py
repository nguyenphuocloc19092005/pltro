from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    # Shared secret: NestJS sends it in the X-Internal-Api-Key header.
    internal_api_key: str = Field(min_length=16)
    # Comma separated list.
    cors_origins: str = "http://localhost:3000,http://localhost:3001"

    # Any OpenAI-compatible Chat Completions endpoint (Gemini, OpenAI, Groq, Ollama...).
    # Leave LLM_API_KEY empty to run in rules-only mode (no external calls).
    llm_api_key: str = ""
    llm_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    llm_model: str = "gemini-2.5-flash"
    llm_timeout_seconds: float = Field(default=6.0, gt=0, le=30)
    llm_temperature: float = Field(default=0.2, ge=0, le=1)

    knowledge_dir: Path = BASE_DIR / "knowledge"
    log_level: str = "INFO"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # values come from env / .env
