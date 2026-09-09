"""Customer Authentication and Verification Schemas."""

import uuid
from decimal import Decimal
from pydantic import BaseModel, Field


class TablePinVerifyRequest(BaseModel):
    table_id: int = Field(..., gt=0, examples=[4])
    pin: str = Field(..., min_length=4, max_length=6, examples=["1234"])
    session_token: str = Field(..., min_length=5, examples=["tok-abc123xyz"])


class TablePinVerifyResponse(BaseModel):
    pin_token: str
    table_id: int
    expires_in: int
    pin_epoch: int


class SendOtpRequest(BaseModel):
    phone: str = Field(..., min_length=7, max_length=20, examples=["9876543210", "+919876543210"])
    table_id: int = Field(..., gt=0, examples=[4])
    session_token: str = Field(..., min_length=5, examples=["tok-abc123xyz"])
    channel: str = Field("WHATSAPP", examples=["WHATSAPP", "SMS"])


class SendOtpResponse(BaseModel):
    status: str
    phone: str
    channel: str
    cooldown_seconds: int
    expires_in_seconds: int
    message: str
    mock_code: str | None = None


class VerifyOtpRequest(BaseModel):
    phone: str = Field(..., min_length=7, max_length=20, examples=["9876543210"])
    otp: str = Field(..., min_length=4, max_length=6, examples=["123456"])
    table_id: int = Field(..., gt=0, examples=[4])
    session_token: str = Field(..., min_length=5, examples=["tok-abc123xyz"])
    name: str | None = Field(None, max_length=100, examples=["Anand"])
    consent_save_contact: bool = Field(False, description="DPDP Act 2023 Explicit Consent")


class VerifyOtpResponse(BaseModel):
    customer_id: uuid.UUID
    session_token: str
    name: str
    phone: str
    is_verified: bool
    active_order_resumed: bool
    migrated_orders_count: int
    claim_code: str | None = None


class ClaimCodeRecoveryRequest(BaseModel):
    table_id: int = Field(..., gt=0, examples=[4])
    claim_code: str = Field(..., min_length=6, max_length=16, examples=["TAB4-8921"])
    session_token: str = Field(..., min_length=5, examples=["tok-abc123xyz"])


class ClaimCodeRecoveryResponse(BaseModel):
    order_id: uuid.UUID
    customer_id: uuid.UUID
    table_id: int
    claim_code: str
    total_amount: Decimal
    status: str
