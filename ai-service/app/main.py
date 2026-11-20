"""PLtro AI service — run: uvicorn app.main:app --reload --port 8000"""

from __future__ import annotations

import logging
import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.schemas import ChatRequest, ChatResponse
from app.services.chat_service import ChatService
from app.services.llm_client import OpenAiCompatibleClient
from app.services.retriever import Bm25Retriever, load_knowledge_base

settings = get_settings()
logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("ai-service")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    http = httpx.AsyncClient()
    passages = load_knowledge_base(settings.knowledge_dir)
    llm = OpenAiCompatibleClient(settings, http)
    app.state.chat_service = ChatService(Bm25Retriever(passages), llm)
    logger.info(
        "Loaded %d knowledge passages. LLM %s",
        len(passages),
        f"enabled ({settings.llm_model})" if llm.enabled else "disabled -> rules-only mode",
    )
    yield
    await http.aclose()


app = FastAPI(title="PLtro AI Service", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Internal-Api-Key"],
)


def verify_api_key(x_internal_api_key: Annotated[str | None, Header()] = None) -> None:
    """Service-to-service auth: only the NestJS backend knows the key."""
    if x_internal_api_key is None or not secrets.compare_digest(x_internal_api_key, settings.internal_api_key):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid internal API key")


def get_chat_service(request: Request) -> ChatService:
    service: ChatService = request.app.state.chat_service
    return service


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "llm": "enabled" if settings.llm_api_key else "disabled"}


@app.post("/chat", response_model=ChatResponse, dependencies=[Depends(verify_api_key)])
async def chat(
    payload: ChatRequest,
    service: Annotated[ChatService, Depends(get_chat_service)],
) -> ChatResponse:
    return await service.handle(payload)
