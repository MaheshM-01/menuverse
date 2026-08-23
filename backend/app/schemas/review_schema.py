"""Review submission schema."""

import uuid
from pydantic import BaseModel, Field


class ReviewCreate(BaseModel):
    order_id: uuid.UUID
    customer_id: uuid.UUID
    table_id: int = Field(..., gt=0)
    rating: int = Field(..., ge=1, le=5)
    comment: str | None = None


class ReviewResponse(BaseModel):
    id: uuid.UUID
    order_id: uuid.UUID
    rating: int
    comment: str | None

    model_config = {"from_attributes": True}
