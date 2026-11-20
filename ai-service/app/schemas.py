"""API contract between NestJS backend and the AI service (snake_case JSON)."""

from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Intent(str, Enum):
    GREETING = "GREETING"
    ASK_POLICY = "ASK_POLICY"
    SEARCH_ROOM = "SEARCH_ROOM"
    BOOK_VIEWING = "BOOK_VIEWING"
    CONFIRM = "CONFIRM"
    CANCEL = "CANCEL"
    OTHER = "OTHER"


class Amenity(str, Enum):
    """Must stay in sync with RoomAmenity in backend/src/database/entities/room.entity.ts."""

    AIR_CONDITIONER = "AIR_CONDITIONER"
    WATER_HEATER = "WATER_HEATER"
    PRIVATE_WC = "PRIVATE_WC"
    KITCHEN = "KITCHEN"
    BALCONY = "BALCONY"
    WINDOW = "WINDOW"
    FRIDGE = "FRIDGE"
    WASHING_MACHINE = "WASHING_MACHINE"
    BED = "BED"
    WARDROBE = "WARDROBE"
    LOFT = "LOFT"
    PARKING = "PARKING"
    FREE_HOURS = "FREE_HOURS"


class _Model(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


# ---------- Request ----------


class HistoryMessage(_Model):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ServiceInfo(_Model):
    name: str
    charge_type: str
    unit_price: int = Field(ge=0)
    unit: str


class BoardingHouseContext(_Model):
    id: int
    name: str
    address: str
    rules: str | None = None
    services: list[ServiceInfo] = Field(default_factory=list)


class SearchResultRef(_Model):
    index: int = Field(ge=1)
    room_id: int
    room_code: str
    house_name: str
    price: int


class PendingBookingContext(_Model):
    room_id: int | None = None
    room_code: str | None = None
    date: str | None = None
    time: str | None = None


class ChatContext(_Model):
    boarding_house: BoardingHouseContext | None = None
    last_search_results: list[SearchResultRef] = Field(default_factory=list, max_length=10)
    pending_booking: PendingBookingContext | None = None


class ChatRequest(_Model):
    session_id: str = Field(min_length=1, max_length=64)
    message: str = Field(min_length=1, max_length=1000)
    history: list[HistoryMessage] = Field(default_factory=list, max_length=20)
    context: ChatContext = Field(default_factory=ChatContext)
    # Current time in Vietnam (ISO 8601 with +07:00), used to resolve "mai", "thứ 7", "15h"...
    now: str


# ---------- Response ----------


class SearchFilters(_Model):
    min_price: int | None = Field(default=None, ge=0)
    max_price: int | None = Field(default=None, ge=0)
    location_text: str | None = Field(default=None, max_length=150)
    amenities: list[Amenity] = Field(default_factory=list)
    min_area: float | None = Field(default=None, ge=0)
    occupants: int | None = Field(default=None, ge=1, le=20)

    def is_empty(self) -> bool:
        return (
            self.min_price is None
            and self.max_price is None
            and self.location_text is None
            and not self.amenities
            and self.min_area is None
            and self.occupants is None
        )


class BookingSlots(_Model):
    room_code: str | None = Field(default=None, max_length=20)
    result_index: int | None = Field(default=None, ge=1, le=10)
    date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    note: str | None = Field(default=None, max_length=300)


class ChatResponse(_Model):
    intent: Intent
    confidence: float = Field(ge=0, le=1)
    # Natural-language answer for GREETING / ASK_POLICY / OTHER.
    # For SEARCH_ROOM / BOOK_VIEWING the backend builds the reply from real DB data.
    reply: str | None = None
    search_filters: SearchFilters | None = None
    booking: BookingSlots | None = None
    sources: list[str] = Field(default_factory=list)
    engine: Literal["llm", "rules"]
