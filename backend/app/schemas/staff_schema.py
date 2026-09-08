"""
Staff Schemas — Employees, Shifts, Attendance, Performance.
"""

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Staff
# ---------------------------------------------------------------------------
class StaffCreate(BaseModel):
    name: str
    phone: str
    email: str | None = None
    role: str = Field("waiter", description="owner, manager, chef, waiter, cashier, host, bartender, cleaner")
    skills: list[str] | None = None
    hourly_rate: Decimal = Decimal("0.00")
    max_hours_per_day: int = 8
    emergency_contact: str | None = None


class StaffUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    email: str | None = None
    role: str | None = None
    skills: list[str] | None = None
    hourly_rate: Decimal | None = None
    max_hours_per_day: int | None = None
    emergency_contact: str | None = None
    is_active: bool | None = None


class StaffResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    phone: str
    email: str | None = None
    role: str
    skills: list[str] | dict | None = None
    hourly_rate: Decimal
    max_hours_per_day: int
    emergency_contact: str | None = None
    is_active: bool
    joined_at: datetime
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Shifts
# ---------------------------------------------------------------------------
class ShiftCreate(BaseModel):
    staff_id: uuid.UUID
    shift_date: datetime
    start_time: str = Field(..., description="HH:MM format, e.g. '09:00'")
    end_time: str = Field(..., description="HH:MM format, e.g. '17:00'")
    station: str | None = None
    notes: str | None = None


class ShiftUpdate(BaseModel):
    start_time: str | None = None
    end_time: str | None = None
    station: str | None = None
    status: str | None = None
    notes: str | None = None


class ShiftResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    staff_id: uuid.UUID
    shift_date: datetime
    start_time: str
    end_time: str
    station: str | None = None
    status: str
    notes: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Attendance
# ---------------------------------------------------------------------------
class ClockInRequest(BaseModel):
    staff_id: uuid.UUID
    notes: str | None = None


class ClockOutRequest(BaseModel):
    staff_id: uuid.UUID
    notes: str | None = None


class AttendanceResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    staff_id: uuid.UUID
    clock_in: datetime
    clock_out: datetime | None = None
    hours_worked: Decimal | None = None
    overtime_hours: Decimal
    status: str
    notes: str | None = None

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Performance
# ---------------------------------------------------------------------------
class StaffPerformanceResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    staff_id: uuid.UUID
    performance_date: datetime
    orders_served: int
    total_revenue: Decimal
    avg_service_time_min: Decimal
    customer_rating_avg: Decimal | None = None
    on_time_delivery_pct: Decimal

    model_config = {"from_attributes": True}


class StaffLeaderboard(BaseModel):
    staff_id: uuid.UUID
    staff_name: str
    role: str
    total_orders: int
    total_revenue: Decimal
    avg_rating: Decimal | None = None
    on_time_pct: Decimal
    rank: int
