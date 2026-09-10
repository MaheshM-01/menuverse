"""Order checkout, append-items, and tracking schemas."""

import uuid
from decimal import Decimal
from datetime import datetime
from pydantic import BaseModel, Field


class OrderItemIn(BaseModel):
    dish_id: uuid.UUID
    quantity: int = Field(1, gt=0)
    special_notes: str | None = None


class OrderCheckout(BaseModel):
    customer_id: uuid.UUID
    table_id: int = Field(..., gt=0)
    items: list[OrderItemIn] = Field(..., min_length=1)
    notes: str | None = None
    qr_mode: str = "DINE"
    destination: str = ""
    customer_name: str | None = None
    customer_phone: str | None = None


class OrderAppendItems(BaseModel):
    customer_id: uuid.UUID
    items: list[OrderItemIn] = Field(..., min_length=1)


class OrderStatusUpdate(BaseModel):
    new_status: str = Field(..., pattern="^(COOKING|READY|SERVED)$")


class OrderRejectIn(BaseModel):
    reason: str = Field("EMPTY_TABLE", description="Reason for rejection, e.g. EMPTY_TABLE, ITEM_OUT_OF_STOCK, PRANK_SUSPECTED")


# ---------- Response Schemas ----------
class OrderItemOut(BaseModel):
    id: uuid.UUID
    dish_id: uuid.UUID
    dish_name: str | None = None
    quantity: int
    unit_price: Decimal
    subtotal: Decimal
    special_notes: str | None

    model_config = {"from_attributes": True}


class OrderResponse(BaseModel):
    id: uuid.UUID
    customer_id: uuid.UUID
    table_id: int
    status: str
    approval_status: str = "APPROVED"
    reject_reason: str | None = None
    batch_number: int
    total_amount: Decimal
    ai_predicted_eta_min: int | None
    claim_code: str | None = None
    sub_table_tab: str | None = None
    token_number: int | None = None
    token_display: str | None = None
    customer_name: str | None = None
    customer_phone: str | None = None
    approval_time_left_sec: int | None = None
    items: list[OrderItemOut] = []
    created_at: datetime

    model_config = {"from_attributes": True}


class OrderTrackResponse(BaseModel):
    order_id: uuid.UUID
    status: str
    approval_status: str = "APPROVED"
    reject_reason: str | None = None
    table_id: int | None = None
    ai_predicted_eta_min: int | None
    claim_code: str | None = None
    sub_table_tab: str | None = None
    token_number: int | None = None
    token_display: str | None = None
    customer_name: str | None = None
    customer_phone: str | None = None
    approval_time_left_sec: int | None = None
    cooking_started_at: datetime | None
    ready_at: datetime | None
    served_at: datetime | None
    total_amount: Decimal
    items: list[OrderItemOut] = []
