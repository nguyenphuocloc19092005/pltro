"""Deterministic Vietnamese intent & entity extraction.

Used when no LLM is configured, when the LLM fails/times out, and to fill gaps in LLM output.
All matching is done on diacritic-folded text; captured spans are read from the original text.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from app.schemas import Amenity, BookingSlots, Intent, SearchFilters
from app.text_utils import fold, nfc

MILLION = 1_000_000
THOUSAND = 1_000

_NUM = r"(\d+(?:[.,]\d+)?)"
# "3tr5" = 3.5 triệu
_PRICE_TR_SHORT = re.compile(r"(\d+)\s*(?:tr|trieu|cu)\s*(\d)\b")
_PRICE_MILLION = re.compile(_NUM + r"\s*(?:trieu|tr|cu|m)(?![a-z])")
_PRICE_THOUSAND = re.compile(_NUM + r"\s*(?:k|nghin|ngan)(?![a-z])")
_PRICE_RANGE = re.compile(
    r"(?:tu\s*)?" + _NUM + r"\s*(?:trieu|tr|cu)?\s*(?:-|den|toi)\s*" + _NUM + r"\s*(?:trieu|tr|cu)(?![a-z])"
)
_MAX_WORDS = ("duoi", "toi da", "khong qua", "max", "<", "re hon", "it hon", "thap hon", "khong vuot")
_MIN_WORDS = ("tren", "toi thieu", "min", ">", "hon", "tu")
_ABOUT_WORDS = ("khoang", "tam", "co", "chung", "xap xi")

_AREA = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:m2|m²|met vuong|m vuong)")
_OCCUPANTS = re.compile(r"(\d{1,2})\s*(?:nguoi|ng)(?![a-z])")

_DISTRICT_NUMBER = re.compile(r"\b(?:quan|q\.?)\s*(\d{1,2})\b")
_NEAR = re.compile(r"\b(?:gan|o gan|quanh|khu vuc|khu|o|tai|o khu)\s+(.+?)(?=\s+(?:co|duoi|tren|gia|khoang|tam|tu|voi|can|cho|,)|[,.?!]|$)")

# Named districts / cities (folded) -> display name
_PLACES: dict[str, str] = {
    "binh thanh": "Bình Thạnh", "go vap": "Gò Vấp", "tan binh": "Tân Bình", "tan phu": "Tân Phú",
    "phu nhuan": "Phú Nhuận", "thu duc": "Thủ Đức", "binh tan": "Bình Tân", "nha be": "Nhà Bè",
    "hoc mon": "Hóc Môn", "cu chi": "Củ Chi", "binh chanh": "Bình Chánh", "cau giay": "Cầu Giấy",
    "dong da": "Đống Đa", "hai ba trung": "Hai Bà Trưng", "hoan kiem": "Hoàn Kiếm",
    "thanh xuan": "Thanh Xuân", "ha dong": "Hà Đông", "long bien": "Long Biên", "tay ho": "Tây Hồ",
    "hoang mai": "Hoàng Mai", "nam tu liem": "Nam Từ Liêm", "bac tu liem": "Bắc Từ Liêm",
    "ninh kieu": "Ninh Kiều", "hai chau": "Hải Châu", "thanh khe": "Thanh Khê", "son tra": "Sơn Trà",
    "di an": "Dĩ An", "thu dau mot": "Thủ Dầu Một", "bien hoa": "Biên Hòa",
}

_AMENITY_KEYWORDS: list[tuple[str, Amenity]] = [
    (r"ban cong", Amenity.BALCONY),
    (r"may lanh|dieu hoa|maylanh", Amenity.AIR_CONDITIONER),
    (r"nong lanh|binh nong|may nuoc nong|nuoc nong", Amenity.WATER_HEATER),
    (r"(?:wc|ve sinh|toilet|nha tam|toi let) (?:rieng|khep kin)|khep kin", Amenity.PRIVATE_WC),
    (r"\bbep\b|nau an", Amenity.KITCHEN),
    (r"cua so", Amenity.WINDOW),
    (r"tu lanh", Amenity.FRIDGE),
    (r"may giat", Amenity.WASHING_MACHINE),
    (r"giuong", Amenity.BED),
    (r"tu quan ao|tu do", Amenity.WARDROBE),
    (r"\bgac\b|gac lung|gac xep", Amenity.LOFT),
    (r"cho de xe|giu xe|de xe|bai xe|nha xe", Amenity.PARKING),
    (r"gio giac tu do|tu do gio giac|gio tu do|khong chung chu|tu do ra vao", Amenity.FREE_HOURS),
]

_CONFIRM = re.compile(r"^(ok|oke|okay|dong y|xac nhan|chot|dung roi|dung|yes|co|uh|u|vang|da|duoc|dat luon)\b")
_CANCEL = re.compile(r"\b(huy|thoi|khong dat|khong can|bo qua|cancel|khong nua|de sau)\b")
_BOOKING = re.compile(r"\b(dat lich|hen xem|di xem|xem phong|dat hen|book|hen lich|lich xem|toi xem|qua xem|ghe xem)\b")
_SEARCH = re.compile(
    r"\b(tim|kiem|can thue|muon thue|thue phong|co phong|phong tro|phong nao|goi y|con phong|phong trong|nha tro|can phong)\b"
)
_POLICY = re.compile(
    r"\b(noi quy|quy dinh|gio giac|gio dong cua|tien dien|tien nuoc|gia dien|gia nuoc|coc|dat coc|hop dong|wifi|phi|"
    r"dich vu|thu cung|nuoi|cho meo|khach|o ghep|thanh toan|tra phong|bao nhieu|chuyen khoan|rac|giu xe|tam tru)\b"
)
_GREETING = re.compile(r"^(xin chao|chao|hello|hi|alo|hey|chao ban|chao shop|ad oi|admin oi)\b")

# ---- booking entities ----
_ROOM_CODE = re.compile(r"\bphong\s+([a-z]?\d{2,4}[a-z]?)\b")
_RESULT_INDEX = re.compile(r"\b(?:phong|can|cai|lua chon|so)\s*(?:thu|so)?\s*(\d{1,2})\b")
_ORDINAL_WORDS = {"dau tien": 1, "thu nhat": 1, "thu hai": 2, "thu ba": 3, "thu tu": 4, "thu nam": 5}
_DATE_NUMERIC = re.compile(r"\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b")
_WEEKDAYS: list[tuple[str, int]] = [
    (r"chu nhat|\bcn\b", 6),
    (r"thu (?:2|hai)\b", 0), (r"thu (?:3|ba)\b", 1), (r"thu (?:4|tu)\b", 2),
    (r"thu (?:5|nam)\b", 3), (r"thu (?:6|sau)\b", 4), (r"thu (?:7|bay)\b", 5),
]
_TIME = re.compile(r"\b(\d{1,2})\s*(?:h|g|gio|:)\s*(\d{1,2}|ruoi)?(?![a-z0-9])")


@dataclass
class RuleResult:
    intent: Intent
    confidence: float
    filters: SearchFilters | None = None
    booking: BookingSlots | None = None
    matched: list[str] = field(default_factory=list)


def _to_number(raw: str) -> float:
    return float(raw.replace(",", "."))


def _preceded_by(text: str, start: int, words: tuple[str, ...], window: int = 14) -> bool:
    before = text[max(0, start - window) : start]
    return any(re.search(rf"(?:^|\s){re.escape(w)}\s*$", before) for w in words)


def extract_prices(folded: str) -> tuple[int | None, int | None]:
    """Returns (min_price, max_price) in VND."""
    range_match = _PRICE_RANGE.search(folded)
    if range_match is not None:
        low = round(_to_number(range_match.group(1)) * MILLION)
        high = round(_to_number(range_match.group(2)) * MILLION)
        return (min(low, high), max(low, high))

    candidates: list[tuple[int, int]] = []  # (position, amount)
    for match in _PRICE_TR_SHORT.finditer(folded):
        candidates.append((match.start(), round((int(match.group(1)) + int(match.group(2)) / 10) * MILLION)))
    covered = {c[0] for c in candidates}
    for match in _PRICE_MILLION.finditer(folded):
        if match.start() not in covered:
            candidates.append((match.start(), round(_to_number(match.group(1)) * MILLION)))
    for match in _PRICE_THOUSAND.finditer(folded):
        amount = round(_to_number(match.group(1)) * THOUSAND)
        if amount >= 300_000:  # ignore "50k phí giữ xe"-like small amounts
            candidates.append((match.start(), amount))
    if not candidates:
        return (None, None)

    position, amount = sorted(candidates)[0]
    if _preceded_by(folded, position, _MAX_WORDS):
        return (None, amount)
    if _preceded_by(folded, position, _ABOUT_WORDS):
        return (round(amount * 0.85 / 100_000) * 100_000, round(amount * 1.15 / 100_000) * 100_000)
    if _preceded_by(folded, position, _MIN_WORDS):
        return (amount, None)
    return (None, amount)


def extract_location(original: str, folded: str) -> str | None:
    match = _DISTRICT_NUMBER.search(folded)
    if match is not None:
        return f"Quận {int(match.group(1))}"
    for key, display in _PLACES.items():
        if re.search(rf"\b{key}\b", folded):
            return display
    near = _NEAR.search(folded)
    if near is not None:
        captured = original[near.start(1) : near.end(1)].strip(" ,.")
        # Avoid capturing generic words ("o day", "khu nay")
        if len(captured) >= 3 and fold(captured) not in {"day", "nay", "do", "dau"}:
            return captured
    return None


def extract_amenities(folded: str) -> list[Amenity]:
    found: list[Amenity] = []
    for pattern, amenity in _AMENITY_KEYWORDS:
        if re.search(pattern, folded) and amenity not in found:
            found.append(amenity)
    return found


def extract_filters(original: str) -> SearchFilters:
    text = nfc(original)
    folded = fold(text)
    min_price, max_price = extract_prices(folded)
    area = _AREA.search(folded)
    occupants = _OCCUPANTS.search(folded)
    return SearchFilters(
        min_price=min_price,
        max_price=max_price,
        location_text=extract_location(text, folded),
        amenities=extract_amenities(folded),
        min_area=_to_number(area.group(1)) if area is not None else None,
        occupants=int(occupants.group(1)) if occupants is not None and 1 <= int(occupants.group(1)) <= 20 else None,
    )


def _resolve_date(folded: str, today: date) -> date | None:
    if re.search(r"\bngay kia\b|\bngay mot\b|\bmot\b", folded):
        return today + timedelta(days=2)
    if re.search(r"\bngay mai\b|\bmai\b", folded):
        return today + timedelta(days=1)
    if re.search(r"\bhom nay\b|\bbay gio\b|\btoi nay\b|\bchieu nay\b|\bsang nay\b", folded):
        return today
    numeric = _DATE_NUMERIC.search(folded)
    if numeric is not None:
        day, month = int(numeric.group(1)), int(numeric.group(2))
        year_raw = numeric.group(3)
        year = today.year if year_raw is None else (int(year_raw) + 2000 if len(year_raw) == 2 else int(year_raw))
        try:
            candidate = date(year, month, day)
        except ValueError:
            return None
        if year_raw is None and candidate < today:
            candidate = date(year + 1, month, day)
        return candidate
    for pattern, weekday in _WEEKDAYS:
        if re.search(pattern, folded):
            if re.search(r"tuan sau|tuan toi", folded):
                next_monday = today + timedelta(days=7 - today.weekday())
                return next_monday + timedelta(days=weekday)
            return today + timedelta(days=(weekday - today.weekday()) % 7)
    return None


def _resolve_time(folded: str) -> str | None:
    for match in _TIME.finditer(folded):
        hour = int(match.group(1))
        minute_raw = match.group(2)
        minute = 30 if minute_raw == "ruoi" else int(minute_raw) if minute_raw is not None else 0
        if hour > 23 or minute > 59:
            continue
        is_morning = re.search(r"\bsang\b|\bam\b", folded) is not None
        is_afternoon = re.search(r"\bchieu\b|\btoi\b|\bpm\b", folded) is not None
        if hour < 12 and (is_afternoon or (hour <= 6 and not is_morning)):
            # Nobody views a room at 3 AM: "3h" without "sáng" means 15:00.
            hour += 12
        return f"{hour:02d}:{minute:02d}"
    return None


def extract_booking(original: str, now: datetime, has_results: bool) -> BookingSlots:
    folded = fold(nfc(original))
    room_code: str | None = None
    result_index: int | None = None

    code_match = _ROOM_CODE.search(folded)
    if code_match is not None and not (has_results and code_match.group(1).isdigit() and int(code_match.group(1)) <= 10):
        room_code = code_match.group(1).upper()
    if room_code is None and has_results:
        for words, index in _ORDINAL_WORDS.items():
            if re.search(rf"\b{words}\b", folded):
                result_index = index
                break
        if result_index is None:
            index_match = _RESULT_INDEX.search(folded)
            if index_match is not None and 1 <= int(index_match.group(1)) <= 10:
                result_index = int(index_match.group(1))

    # Strip the room part so "phòng 101" is not read as a time/date.
    folded_for_time = _ROOM_CODE.sub(" ", folded)
    resolved_date = _resolve_date(folded_for_time, now.date())
    resolved_time = _resolve_time(folded_for_time)
    return BookingSlots(
        room_code=room_code,
        result_index=result_index,
        date=resolved_date.isoformat() if resolved_date is not None else None,
        time=resolved_time,
    )


def detect(original: str, now: datetime, has_results: bool, has_pending_booking: bool) -> RuleResult:
    text = nfc(original).strip()
    folded = fold(text)
    word_count = len(folded.split())

    if has_pending_booking and word_count <= 5 and _CANCEL.search(folded):
        return RuleResult(Intent.CANCEL, 0.9)
    if has_pending_booking and word_count <= 5 and _CONFIRM.search(folded):
        return RuleResult(Intent.CONFIRM, 0.85)

    filters = extract_filters(text)
    booking = extract_booking(text, now, has_results)
    has_booking_slots = booking.date is not None or booking.time is not None

    if _BOOKING.search(folded) or (has_pending_booking and (has_booking_slots or booking.room_code or booking.result_index)):
        return RuleResult(Intent.BOOK_VIEWING, 0.8, booking=booking)
    if _SEARCH.search(folded) or (not filters.is_empty() and filters.location_text is not None) or (
        filters.max_price is not None and not _POLICY.search(folded)
    ):
        return RuleResult(Intent.SEARCH_ROOM, 0.8 if not filters.is_empty() else 0.6, filters=filters)
    if _POLICY.search(folded) or folded.endswith("?") or folded.startswith(("co ", "duoc ", "lam sao", "nhu the nao")):
        return RuleResult(Intent.ASK_POLICY, 0.6)
    if _GREETING.search(folded):
        return RuleResult(Intent.GREETING, 0.9)
    if not filters.is_empty():
        return RuleResult(Intent.SEARCH_ROOM, 0.5, filters=filters)
    return RuleResult(Intent.OTHER, 0.3)
