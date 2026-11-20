"""Vietnamese text helpers: diacritic folding that preserves string length (so regex
matches on the folded text map 1:1 back to the original text) and tokenization."""

from __future__ import annotations

import re
import unicodedata

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _fold_char(char: str) -> str:
    if char in ("đ", "Đ"):
        return "d"
    decomposed = unicodedata.normalize("NFD", char)
    base = "".join(c for c in decomposed if unicodedata.category(c) != "Mn")
    return base.lower() if len(base) == 1 else char.lower()


def fold(text: str) -> str:
    """'Phòng Quận 7 có ban công' -> 'phong quan 7 co ban cong' (same length as NFC input)."""
    return "".join(_fold_char(c) for c in unicodedata.normalize("NFC", text))


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def tokenize(text: str) -> list[str]:
    """Folded unigrams + bigrams (Vietnamese words are often 2 syllables)."""
    words = _TOKEN_RE.findall(fold(text))
    bigrams = [f"{a}_{b}" for a, b in zip(words, words[1:])]
    return words + bigrams
