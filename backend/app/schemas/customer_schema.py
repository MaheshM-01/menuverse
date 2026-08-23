"""Customer registration request/response schemas."""

import uuid
from pydantic import BaseModel, Field


class CustomerRegister(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, examples=["Anand"])
    phone: str | None = Field(None, max_length=20, examples=["9876543210"])
    table_id: int | None = Field(None, examples=[4])
    order_mode: str = Field("DINE_IN", examples=["DINE_IN", "TAKEAWAY", "PRE_BOOKING"])


class CustomerResponse(BaseModel):
    customer_id: uuid.UUID
    session_token: str
    name: str
    table_id: int | None = None

    model_config = {"from_attributes": True}
