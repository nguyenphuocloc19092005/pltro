"""Lightweight RAG retriever: BM25 over Markdown knowledge files + per-request context
(rules and service prices of the boarding house the user is looking at).
No vector DB / embeddings needed, which keeps the service small enough for Render free tier."""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

from app.schemas import ChatContext
from app.text_utils import tokenize

_HEADING = re.compile(r"^##\s+(.+)$", re.MULTILINE)


@dataclass(frozen=True)
class Passage:
    id: str
    title: str
    text: str


@dataclass(frozen=True)
class ScoredPassage:
    passage: Passage
    score: float


def load_knowledge_base(directory: Path) -> list[Passage]:
    """Splits every *.md file into one passage per '## ' section."""
    passages: list[Passage] = []
    for file in sorted(directory.glob("*.md")):
        content = file.read_text(encoding="utf-8")
        headings = list(_HEADING.finditer(content))
        for index, heading in enumerate(headings):
            end = headings[index + 1].start() if index + 1 < len(headings) else len(content)
            body = content[heading.end() : end].strip()
            if body:
                passages.append(Passage(id=f"{file.stem}#{index + 1}", title=heading.group(1).strip(), text=body))
    return passages


def context_passages(context: ChatContext) -> list[Passage]:
    house = context.boarding_house
    if house is None:
        return []
    passages: list[Passage] = []
    if house.rules:
        passages.append(Passage(id=f"house-{house.id}-rules", title=f"Nội quy {house.name}", text=house.rules))
    if house.services:
        lines = [f"- {s.name}: {s.unit_price:,} đ/{s.unit}".replace(",", ".") for s in house.services]
        passages.append(
            Passage(
                id=f"house-{house.id}-services",
                title=f"Bảng giá dịch vụ {house.name} (tiền điện, tiền nước, wifi, rác, giữ xe)",
                text="\n".join(lines),
            )
        )
    passages.append(
        Passage(id=f"house-{house.id}-address", title=f"Địa chỉ {house.name}", text=f"{house.name}: {house.address}")
    )
    return passages


class Bm25Retriever:
    def __init__(self, passages: list[Passage], k1: float = 1.5, b: float = 0.75) -> None:
        self._static = passages
        self._k1 = k1
        self._b = b

    def retrieve(self, query: str, extra: list[Passage], top_k: int = 3, min_score: float = 1.0) -> list[ScoredPassage]:
        corpus = self._static + extra
        if not corpus:
            return []
        documents = [tokenize(f"{p.title} {p.text}") for p in corpus]
        query_terms = set(tokenize(query))
        if not query_terms:
            return []

        avg_len = sum(len(d) for d in documents) / len(documents)
        doc_freq: Counter[str] = Counter()
        for doc in documents:
            doc_freq.update(set(doc))

        scored: list[ScoredPassage] = []
        total = len(documents)
        for passage, doc in zip(corpus, documents):
            counts = Counter(doc)
            score = 0.0
            for term in query_terms:
                tf = counts.get(term, 0)
                if tf == 0:
                    continue
                idf = math.log(1 + (total - doc_freq[term] + 0.5) / (doc_freq[term] + 0.5))
                score += idf * tf * (self._k1 + 1) / (tf + self._k1 * (1 - self._b + self._b * len(doc) / avg_len))
            # House-specific data wins over generic FAQ on ties.
            if passage.id.startswith("house-"):
                score *= 1.3
            if score >= min_score:
                scored.append(ScoredPassage(passage, score))
        scored.sort(key=lambda item: item.score, reverse=True)
        return scored[:top_k]
