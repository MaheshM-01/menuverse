"""Table status and floor plan schemas."""

import uuid
from datetime import datetime
from pydantic import BaseModel


class TableActiveSession(BaseModel):
    customer_id: str
    name: str
    status: str


class TableStatusResponse(BaseModel):
    id: int
    label: str
    capacity: int
    is_occupied: bool
    status: str
    current_customer_name: str | None = None
    occupied_since: datetime | None = None
    qr_version: int = 1
    qr_token: str | None = None
    active_sessions_count: int = 0
    active_sessions: list[TableActiveSession] = []
    running_total: float = 0.0
    seated_duration_min: int = 0

    model_config = {"from_attributes": True}


class FloorPlanResponse(BaseModel):
    tables: list[TableStatusResponse]
    total_tables: int
    occupied_count: int
    empty_count: int
