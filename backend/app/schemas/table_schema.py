"""Table status and floor plan schemas."""

import uuid
from datetime import datetime
from pydantic import BaseModel


class TableStatusResponse(BaseModel):
    id: int
    label: str
    capacity: int
    is_occupied: bool
    status: str
    current_customer_name: str | None = None
    occupied_since: datetime | None = None

    model_config = {"from_attributes": True}


class FloorPlanResponse(BaseModel):
    tables: list[TableStatusResponse]
    total_tables: int
    occupied_count: int
    empty_count: int
