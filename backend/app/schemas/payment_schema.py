"""
Payment Schemas V3 — Gateway-Agnostic Request/Response Models.

Supports all 7 payment methods and full payment state machine.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Request Models
# ---------------------------------------------------------------------------
class InitiatePaymentRequest(BaseModel):
    """Customer selects payment method and initiates payment."""
    order_id: uuid.UUID
    customer_id: uuid.UUID
    payment_method: str = Field(
        ...,
        description="One of: CASH, UPI, CARD, POS_SWIPE, BANK_TRANSFER, WALLET, SPLIT"
    )
    amount: Decimal | None = Field(
        None,
        description="Payment amount. If None, uses order total (full payment)."
    )
    staff_txn_reference: str | None = Field(
        None,
        description="Staff-entered transaction reference (for POS swipe / manual UPI)."
    )
    split_payment: bool = False
    whatsapp_receipt_requested: bool = False


class VerifyPaymentRequest(BaseModel):
    """Staff verifies a manual payment or gateway webhook confirms."""
    payment_id: uuid.UUID
    gateway_payment_id: str = ""
    gateway_signature: str = ""
    staff_txn_reference: str = ""


class RefundRequest(BaseModel):
    """Request refund for a completed payment."""
    payment_id: uuid.UUID
    amount: Decimal | None = Field(None, description="Partial refund amount. None = full refund.")
    reason: str = ""


class DayEndSettlementRequest(BaseModel):
    """Generate day-end settlement report."""
    settlement_date: datetime


class WebhookPayload(BaseModel):
    """Generic webhook payload from any payment gateway."""
    provider: str = ""
    event_type: str = ""
    data: dict[str, Any] = {}


# ---------------------------------------------------------------------------
# Response Models
# ---------------------------------------------------------------------------
class PaymentResponse(BaseModel):
    """Standard payment response."""
    id: uuid.UUID
    tenant_id: uuid.UUID
    order_id: uuid.UUID
    amount: Decimal
    payment_method: str
    status: str
    gateway_provider: str
    gateway_order_id: str | None = None
    gateway_txn_id: str | None = None
    staff_txn_reference: str | None = None
    retry_count: int = 0
    last_error: str | None = None
    refund_amount: Decimal | None = None
    refund_reason: str | None = None
    verified_at: datetime | None = None
    created_at: datetime
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


class PaymentInitiateResponse(BaseModel):
    """Response after initiating a payment."""
    payment: PaymentResponse
    gateway_data: dict[str, Any] = {}
    qr_data: str = ""
    checkout_url: str = ""
    instructions: str = ""


class DayEndSettlementResponse(BaseModel):
    """Day-end settlement report."""
    id: uuid.UUID
    settlement_date: datetime
    total_orders: int
    gross_revenue: Decimal
    net_revenue: Decimal
    cash_collected: Decimal
    upi_collected: Decimal
    card_collected: Decimal
    pos_swipe_collected: Decimal
    other_collected: Decimal
    refunds_total: Decimal
    settlement_data: dict[str, Any] | None = None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PaymentSummaryResponse(BaseModel):
    """Summary of payments for an order."""
    order_id: uuid.UUID
    total_amount: Decimal
    total_paid: Decimal
    total_pending: Decimal
    total_refunded: Decimal
    is_fully_paid: bool
    payments: list[PaymentResponse]
