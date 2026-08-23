"""Payment schemas — Stripe intent, cash request, cash verification."""

import uuid
from decimal import Decimal
from datetime import datetime
from pydantic import BaseModel, Field


class PaymentIntentRequest(BaseModel):
    order_id: uuid.UUID


class PaymentIntentResponse(BaseModel):
    client_secret: str
    amount: Decimal
    payment_id: uuid.UUID


class CashPaymentRequest(BaseModel):
    order_id: uuid.UUID
    customer_id: uuid.UUID


class CashVerifyRequest(BaseModel):
    order_id: uuid.UUID


class PaymentResponse(BaseModel):
    id: uuid.UUID
    order_id: uuid.UUID
    amount: Decimal
    payment_method: str
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}
