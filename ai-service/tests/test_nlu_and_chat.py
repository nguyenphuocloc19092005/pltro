from __future__ import annotations

import asyncio
from datetime import datetime
from pathlib import Path

import pytest

from app.schemas import Amenity, BoardingHouseContext, ChatContext, ChatRequest, Intent, PendingBookingContext, ServiceInfo
from app.services.chat_service import ChatService, LlmError, LlmMessage
from app.services.retriever import Bm25Retriever, load_knowledge_base
from app.services.rule_nlu import detect

NOW = datetime.fromisoformat("2026-11-19T17:55:00+07:00")  # Thursday
KNOWLEDGE = Path(__file__).resolve().parent.parent / "knowledge"


@pytest.mark.parametrize(
    ("message", "min_price", "max_price", "location", "amenities"),
    [
        ("Tìm phòng dưới 3 triệu ở Quận 7 có ban công", None, 3_000_000, "Quận 7", [Amenity.BALCONY]),
        ("phòng từ 2 đến 3.5 triệu ở Bình Thạnh", 2_000_000, 3_500_000, "Bình Thạnh", []),
        ("có phòng nào tầm 2tr5 gần ĐH Nguyễn Tất Thành, có máy lạnh không", 2_100_000, 2_900_000,
         "ĐH Nguyễn Tất Thành", [Amenity.AIR_CONDITIONER]),
        ("cần thuê phòng q.10 wc riêng có gác", None, None, "Quận 10", [Amenity.PRIVATE_WC, Amenity.LOFT]),
    ],
)
def test_search_extraction(
    message: str, min_price: int | None, max_price: int | None, location: str, amenities: list[Amenity]
) -> None:
    result = detect(message, NOW, has_results=False, has_pending_booking=False)
    assert result.intent == Intent.SEARCH_ROOM
    assert result.filters is not None
    assert result.filters.min_price == min_price
    assert result.filters.max_price == max_price
    assert result.filters.location_text == location
    assert result.filters.amenities == amenities


@pytest.mark.parametrize(
    ("message", "has_results", "room_code", "index", "date", "time"),
    [
        ("Đặt lịch xem phòng A102 chiều thứ 7 lúc 3h", False, "A102", None, "2026-11-21", "15:00"),
        ("cho mình xem phòng số 2 lúc 9h sáng mai", True, None, 2, "2026-11-20", "09:00"),
        ("đặt lịch 10h30 thứ 2 tuần sau", False, None, None, "2026-11-23", "10:30"),
    ],
)
def test_booking_extraction(
    message: str, has_results: bool, room_code: str | None, index: int | None, date: str, time: str
) -> None:
    result = detect(message, NOW, has_results=has_results, has_pending_booking=False)
    assert result.intent == Intent.BOOK_VIEWING
    assert result.booking is not None
    assert result.booking.room_code == room_code
    assert result.booking.result_index == index
    assert result.booking.date == date
    assert result.booking.time == time


def test_confirm_and_cancel_only_with_pending_booking() -> None:
    assert detect("ok", NOW, True, True).intent == Intent.CONFIRM
    assert detect("thôi hủy đi", NOW, True, True).intent == Intent.CANCEL
    assert detect("ok", NOW, False, False).intent != Intent.CONFIRM


class _FailingLlm:
    @property
    def enabled(self) -> bool:
        return True

    async def complete_json(self, messages: list[LlmMessage]) -> dict[str, object]:
        raise LlmError("simulated timeout")


class _FakeLlm:
    @property
    def enabled(self) -> bool:
        return True

    async def complete_json(self, messages: list[LlmMessage]) -> dict[str, object]:
        return {
            "intent": "SEARCH_ROOM",
            "confidence": 0.9,
            "reply": None,
            "search_filters": {"max_price": 3000000, "location_text": "Quận 7", "amenities": ["BALCONY", "POOL"]},
            "booking": None,
            "sources": [],
        }


def _request(message: str, context: ChatContext | None = None) -> ChatRequest:
    return ChatRequest(session_id="s1", message=message, now=NOW.isoformat(), context=context or ChatContext())


def test_policy_answer_uses_house_context_in_rules_mode() -> None:
    service = ChatService(Bm25Retriever(load_knowledge_base(KNOWLEDGE)), llm=_FailingLlm())
    context = ChatContext(
        boarding_house=BoardingHouseContext(
            id=7,
            name="Nhà trọ An Phú",
            address="12 Nguyễn Văn Linh",
            rules="Đóng cổng lúc 23h. Không nuôi chó mèo.",
            services=[ServiceInfo(name="Tiền điện", charge_type="METERED", unit_price=3500, unit="kWh")],
        )
    )
    response = asyncio.run(service.handle(_request("tiền điện bao nhiêu 1 số vậy?", context)))
    assert response.engine == "rules"
    assert response.intent == Intent.ASK_POLICY
    assert response.reply is not None and "3.500" in response.reply
    assert response.sources == ["house-7-services"]


def test_llm_output_is_sanitized() -> None:
    service = ChatService(Bm25Retriever([]), llm=_FakeLlm())
    response = asyncio.run(service.handle(_request("tìm phòng dưới 3 triệu quận 7 có ban công và hồ bơi")))
    assert response.engine == "llm"
    assert response.search_filters is not None
    assert response.search_filters.amenities == [Amenity.BALCONY]  # "POOL" dropped


def test_confirm_skips_llm() -> None:
    service = ChatService(Bm25Retriever([]), llm=_FakeLlm())
    context = ChatContext(pending_booking=PendingBookingContext(room_id=1, date="2026-11-20", time="15:00"))
    response = asyncio.run(service.handle(_request("xác nhận", context)))
    assert response.intent == Intent.CONFIRM
    assert response.engine == "rules"
