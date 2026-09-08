"""
Staff API — Employee CRUD, Shift Scheduling, Attendance, Performance.
"""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.core.tenant import get_current_tenant
from app.db.models import Admin, Tenant
from app.schemas.staff_schema import (
    AttendanceResponse,
    ClockInRequest,
    ClockOutRequest,
    ShiftCreate,
    ShiftResponse,
    ShiftUpdate,
    StaffCreate,
    StaffLeaderboard,
    StaffPerformanceResponse,
    StaffResponse,
    StaffUpdate,
)
from app.services import staff_service

router = APIRouter(prefix="/api/v1/staff", tags=["Staff Management"])


# ---------------------------------------------------------------------------
# Staff CRUD
# ---------------------------------------------------------------------------
@router.post("/", response_model=StaffResponse, status_code=201)
async def create_staff(
    body: StaffCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Add a new staff member."""
    staff = await staff_service.create_staff(db, tenant.id, body.model_dump())
    await db.commit()
    return staff


@router.get("/", response_model=list[StaffResponse])
async def list_staff(
    active_only: bool = True,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """List all staff members."""
    return await staff_service.get_all_staff(db, tenant.id, active_only)


@router.get("/{staff_id}", response_model=StaffResponse)
async def get_staff(
    staff_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get a specific staff member."""
    staff = await staff_service.get_staff_by_id(db, staff_id)
    if not staff:
        raise HTTPException(status_code=404, detail="Staff member not found")
    return staff


@router.patch("/{staff_id}", response_model=StaffResponse)
async def update_staff(
    staff_id: uuid.UUID,
    body: StaffUpdate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Update staff member details."""
    try:
        staff = await staff_service.update_staff(db, staff_id, body.model_dump(exclude_unset=True))
        await db.commit()
        return staff
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/role/{role}", response_model=list[StaffResponse])
async def get_staff_by_role(
    role: str,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get all staff of a specific role."""
    return await staff_service.get_staff_by_role(db, tenant.id, role)


# ---------------------------------------------------------------------------
# Shifts
# ---------------------------------------------------------------------------
@router.post("/shifts", response_model=ShiftResponse, status_code=201)
async def create_shift(
    body: ShiftCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Create a new shift assignment."""
    shift = await staff_service.create_shift(db, tenant.id, body.model_dump())
    await db.commit()
    return shift


@router.get("/shifts/date/{date_str}", response_model=list[ShiftResponse])
async def get_shifts_for_date(
    date_str: str,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get all shifts for a specific date (YYYY-MM-DD)."""
    try:
        target_date = datetime.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    return await staff_service.get_shifts_for_date(db, tenant.id, target_date)


@router.patch("/shifts/{shift_id}", response_model=ShiftResponse)
async def update_shift(
    shift_id: uuid.UUID,
    body: ShiftUpdate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Update shift details."""
    try:
        shift = await staff_service.update_shift(db, shift_id, body.model_dump(exclude_unset=True))
        await db.commit()
        return shift
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


# ---------------------------------------------------------------------------
# Attendance
# ---------------------------------------------------------------------------
@router.post("/attendance/clock-in", response_model=AttendanceResponse, status_code=201)
async def clock_in(
    body: ClockInRequest,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Record staff clock-in."""
    try:
        attendance = await staff_service.clock_in(db, tenant.id, body.staff_id, body.notes)
        await db.commit()
        return attendance
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/attendance/clock-out", response_model=AttendanceResponse)
async def clock_out(
    body: ClockOutRequest,
    db: AsyncSession = Depends(get_db),
):
    """Record staff clock-out — auto-calculates hours and overtime."""
    try:
        attendance = await staff_service.clock_out(db, body.staff_id, body.notes)
        await db.commit()
        return attendance
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/attendance/date/{date_str}", response_model=list[AttendanceResponse])
async def get_attendance(
    date_str: str,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get attendance records for a specific date."""
    try:
        target_date = datetime.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    return await staff_service.get_attendance_for_date(db, tenant.id, target_date)


# ---------------------------------------------------------------------------
# Performance & Leaderboard
# ---------------------------------------------------------------------------
@router.get("/leaderboard", response_model=list[StaffLeaderboard])
async def get_leaderboard(
    start_date: str = Query(..., description="YYYY-MM-DD"),
    end_date: str = Query(..., description="YYYY-MM-DD"),
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get staff leaderboard ranked by performance."""
    try:
        start = datetime.fromisoformat(start_date)
        end = datetime.fromisoformat(end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    return await staff_service.get_staff_leaderboard(db, tenant.id, start, end)
