"""
Pydantic Schemas for KOT & KDS Operations.
Following Agentic Awesome Skills (AAS) Phase 2 Backend Architecture & API Engineering.
"""

from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field


# --- Kitchen Station Schemas ---
class KitchenStationBase(BaseModel):
    name: str = Field(..., max_length=100)
    station_type: str = Field(default="hot_kitchen")
    capacity: int = Field(default=5, ge=1, le=50)
    is_active: bool = Field(default=True)
    display_order: int = Field(default=0)
    categories: list[str] = Field(default_factory=list)
    language_code: str = Field(default="en")
    printer_ip: str | None = None
    printer_port: int = Field(default=9100)


class KitchenStationCreate(KitchenStationBase):
    pass


class KitchenStationUpdate(BaseModel):
    name: str | None = None
    station_type: str | None = None
    capacity: int | None = None
    is_active: bool | None = None
    display_order: int | None = None
    categories: list[str] | None = None
    language_code: str | None = None
    printer_ip: str | None = None
    printer_port: int | None = None


class KitchenStationResponse(KitchenStationBase):
    id: UUID
    tenant_id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- KOT Ticket Schemas ---
class KOTItemDetail(BaseModel):
    dish_id: str
    name: str
    qty: int
    modifiers: list[str] = Field(default_factory=list)
    notes: str | None = None
    status: str = Field(default="PENDING")  # PENDING -> IN_PROGRESS -> READY
    started_at: str | None = None
    ready_at: str | None = None


class KOTTicketResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    order_id: UUID
    station_id: UUID
    ticket_number: int
    status: str
    priority_score: float
    predicted_prep_seconds: int | None = None
    actual_prep_seconds: int | None = None
    assigned_chef_id: UUID | None = None
    items_json: list[dict[str, Any]]
    started_at: datetime | None = None
    completed_at: datetime | None = None
    bumped_at: datetime | None = None
    version: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- KOT Actions & Gestures ---
class KOTActionRequest(BaseModel):
    item_index: int | None = None
    chef_id: UUID | None = None
    notes: str | None = None


class OrderModificationItem(BaseModel):
    dish_id: UUID
    name: str
    quantity: int = Field(..., ge=1)
    notes: str | None = None
    modifiers: list[str] = Field(default_factory=list)


class OrderModificationRequest(BaseModel):
    added_items: list[OrderModificationItem] = Field(default_factory=list)
    removed_item_indices: list[int] = Field(default_factory=list)
    reason: str | None = None


# --- 86 List Availability ---
class AvailabilityToggleRequest(BaseModel):
    dish_id: UUID
    is_available: bool
    reason: str | None = None
    auto_86_threshold: int | None = None


class AvailabilityResponse(BaseModel):
    dish_id: UUID
    name: str
    is_available: bool
    last_86_reason: str | None = None
    last_86_at: datetime | None = None
