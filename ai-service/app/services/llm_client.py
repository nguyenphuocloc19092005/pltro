"""Minimal async client for any OpenAI-compatible /chat/completions endpoint."""

from __future__ import annotations

import json
import logging
import re

import httpx
from pydantic import BaseModel, ValidationError

from app.config import Settings
from app.services.chat_service import LlmError, LlmMessage

logger = logging.getLogger(__name__)

_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


class _CompletionMessage(BaseModel):
    content: str | None = None


class _CompletionChoice(BaseModel):
    message: _CompletionMessage


class _CompletionResponse(BaseModel):
    choices: list[_CompletionChoice]


def parse_json_object(raw: str) -> dict[str, object]:
    """Accepts plain JSON or JSON wrapped in ``` fences / surrounding text."""
    text = _FENCE.sub("", raw.strip())
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise LlmError("LLM response does not contain a JSON object")
    try:
        parsed: object = json.loads(text[start : end + 1])
    except json.JSONDecodeError as error:
        raise LlmError(f"Invalid JSON from LLM: {error}") from error
    if not isinstance(parsed, dict):
        raise LlmError("LLM JSON is not an object")
    return {str(key): value for key, value in parsed.items()}


class OpenAiCompatibleClient:
    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._settings = settings
        self._http = http

    @property
    def enabled(self) -> bool:
        return self._settings.llm_api_key != ""

    async def complete_json(self, messages: list[LlmMessage]) -> dict[str, object]:
        url = f"{self._settings.llm_base_url.rstrip('/')}/chat/completions"
        payload = {
            "model": self._settings.llm_model,
            "messages": messages,
            "temperature": self._settings.llm_temperature,
            "response_format": {"type": "json_object"},
        }
        try:
            response = await self._http.post(
                url,
                json=payload,
                headers={"Authorization": f"Bearer {self._settings.llm_api_key}"},
                timeout=self._settings.llm_timeout_seconds,
            )
        except httpx.TimeoutException as error:
            raise LlmError("LLM request timed out") from error
        except httpx.HTTPError as error:
            raise LlmError(f"LLM request failed: {error}") from error

        if response.status_code >= 400:
            logger.warning("LLM HTTP %s: %s", response.status_code, response.text[:300])
            raise LlmError(f"LLM returned HTTP {response.status_code}")

        try:
            completion = _CompletionResponse.model_validate(response.json())
        except (ValidationError, ValueError) as error:
            raise LlmError("Unexpected LLM response shape") from error
        if not completion.choices or completion.choices[0].message.content is None:
            raise LlmError("LLM returned an empty answer")
        return parse_json_object(completion.choices[0].message.content)
