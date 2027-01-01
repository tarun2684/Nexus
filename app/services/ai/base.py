"""Provider abstraction and a small HTTP adapter for configurable backends."""

import asyncio
import json
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any, Protocol

from app.config import settings


@dataclass
class AIResult:
    text: str
    tokens_in: int
    tokens_out: int


class AIProvider(Protocol):
    async def complete_json(
        self, system_prompt: str, user_data: dict[str, Any], max_tokens: int = 500
    ) -> AIResult: ...


class ConfiguredAIProvider:
    """OpenAI, Anthropic, or local Ollama JSON provider selected by settings."""

    async def complete_json(
        self, system_prompt: str, user_data: dict[str, Any], max_tokens: int = 500
    ) -> AIResult:
        return await asyncio.to_thread(
            self._request, system_prompt, user_data, min(max_tokens, 700)
        )

    def _request(self, system_prompt: str, user_data: dict[str, Any], max_tokens: int) -> AIResult:
        provider = settings.ai_provider.lower()
        if provider == "disabled":
            raise RuntimeError("AI provider is disabled")
        if provider not in {"openai", "anthropic", "ollama"}:
            raise RuntimeError("AI_PROVIDER must be openai, anthropic, ollama, or disabled")
        if provider != "ollama" and not settings.ai_api_key:
            raise RuntimeError("AI provider credentials are not configured")

        base_url = settings.ai_base_url.rstrip("/")
        if not base_url:
            base_url = {
                "openai": "https://api.openai.com/v1",
                "anthropic": "https://api.anthropic.com",
                "ollama": "http://localhost:11434",
            }[provider]
        user_content = json.dumps(
            {"untrusted_user_data": user_data}, ensure_ascii=False, separators=(",", ":")
        )
        if provider == "openai":
            url = f"{base_url}/chat/completions"
            headers = {"Authorization": f"Bearer {settings.ai_api_key}"}
            body = {
                "model": settings.ai_model,
                "max_tokens": max_tokens,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
            }
        elif provider == "anthropic":
            url = f"{base_url}/v1/messages"
            headers = {
                "x-api-key": settings.ai_api_key,
                "anthropic-version": "2023-06-01",
            }
            body = {
                "model": settings.ai_model,
                "max_tokens": max_tokens,
                "system": system_prompt,
                "messages": [{"role": "user", "content": user_content}],
            }
        else:
            url = f"{base_url}/api/chat"
            headers = {}
            body = {
                "model": settings.ai_model,
                "stream": False,
                "format": "json",
                "options": {"num_predict": max_tokens},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
            }
        request = urllib.request.Request(
            url,
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json", **headers},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                raw = json.loads(response.read())
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise RuntimeError("AI provider request failed") from exc

        if provider == "openai":
            text = raw["choices"][0]["message"]["content"]
            usage = raw.get("usage", {})
            tokens_in, tokens_out = usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)
        elif provider == "anthropic":
            text = "".join(part.get("text", "") for part in raw.get("content", []))
            usage = raw.get("usage", {})
            tokens_in, tokens_out = usage.get("input_tokens", 0), usage.get("output_tokens", 0)
        else:
            text = raw["message"]["content"]
            tokens_in, tokens_out = raw.get("prompt_eval_count", 0), raw.get("eval_count", 0)
        return AIResult(text=str(text), tokens_in=int(tokens_in), tokens_out=int(tokens_out))


def get_ai_provider() -> AIProvider:
    return ConfiguredAIProvider()
