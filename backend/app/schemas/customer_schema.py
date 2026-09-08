from datetime import datetime
import uuid
from pydantic import BaseModel, Field


class CustomerRegister(BaseModel):
    name: str | None = Field("Guest Diner", max_length=100, examples=["Anand"])
    phone: str | None = Field(None, max_length=20, examples=["9876543210"])
    table_id: int | None = Field(None, examples=[4])
    order_mode: str = Field("DINE_IN", examples=["DINE_IN", "TAKEAWAY", "PRE_BOOKING"])
    device_token: str | None = Field(None, max_length=255, examples=["dev_uuid_12345"])
    qr_token: str | None = Field(None, examples=["b12e2f38-..."])


class CustomerResponse(BaseModel):
    customer_id: uuid.UUID
    session_token: str
    name: str
    table_id: int | None = None
    status: str = "ACTIVE"
    expires_at: datetime | None = None

    model_config = {"from_attributes": True}
