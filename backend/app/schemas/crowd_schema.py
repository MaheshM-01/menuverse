"""Crowd control schemas — Rush Mode and Order Pause."""

from pydantic import BaseModel, Field


class RushModeToggle(BaseModel):
    enabled: bool
    buffer_min: int = Field(10, ge=0, le=30)


class PauseOrdersRequest(BaseModel):
    duration_min: int = Field(10, ge=1, le=60)


class CrowdStatusResponse(BaseModel):
    rush_mode_active: bool = False
    rush_buffer_min: int = 0
    orders_paused: bool = False
    pause_remaining_sec: int = 0
