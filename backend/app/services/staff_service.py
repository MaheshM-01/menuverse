"""
Staff Service — Employee Management, Shifts, Attendance, Performance Tracking.

Core operations:
- CRUD for staff members with role-based access
- Shift scheduling and assignment
- Clock in/out with automatic hours calculation
- Daily performance metric computation
"""

import uuid
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select, func, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    Attendance,
    Order,
    Review,
    Shift,
    Staff,
    StaffPerformance,
    Tenant,
)


# ---------------------------------------------------------------------------
# Staff CRUD
# ---------------------------------------------------------------------------
async def create_staff(
    db: AsyncSession, tenant_id: uuid.UUID, data: dict
) -> Staff:
    """Create a new staff member."""
    staff = Staff(tenant_id=tenant_id, **data)
    db.add(staff)
    await db.flush()
    return staff


async def get_all_staff(
    db: AsyncSession, tenant_id: uuid.UUID, active_only: bool = True
) -> list[Staff]:
    """Get all staff for a tenant."""
    query = select(Staff).where(Staff.tenant_id == tenant_id)
    if active_only:
        query = query.where(Staff.is_active == True)
    query = query.order_by(Staff.name)
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_staff_by_id(
    db: AsyncSession, staff_id: uuid.UUID
) -> Staff | None:
    """Get a staff member by ID."""
    result = await db.execute(select(Staff).where(Staff.id == staff_id))
    return result.scalar_one_or_none()


async def update_staff(
    db: AsyncSession, staff_id: uuid.UUID, data: dict
) -> Staff:
    """Update staff member details."""
    result = await db.execute(select(Staff).where(Staff.id == staff_id))
    staff = result.scalar_one_or_none()
    if not staff:
        raise ValueError("Staff member not found")
    for key, value in data.items():
        if value is not None:
            setattr(staff, key, value)
    await db.flush()
    return staff


async def get_staff_by_role(
    db: AsyncSession, tenant_id: uuid.UUID, role: str
) -> list[Staff]:
    """Get all staff of a specific role."""
    result = await db.execute(
        select(Staff).where(
            Staff.tenant_id == tenant_id,
            Staff.role == role,
            Staff.is_active == True,
        ).order_by(Staff.name)
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Shift Management
# ---------------------------------------------------------------------------
async def create_shift(
    db: AsyncSession, tenant_id: uuid.UUID, data: dict
) -> Shift:
    """Create a new shift assignment."""
    shift = Shift(tenant_id=tenant_id, **data)
    db.add(shift)
    await db.flush()
    return shift


async def get_shifts_for_date(
    db: AsyncSession, tenant_id: uuid.UUID, shift_date: datetime
) -> list[Shift]:
    """Get all shifts for a specific date."""
    start = shift_date.replace(hour=0, minute=0, second=0, microsecond=0)
    end = shift_date.replace(hour=23, minute=59, second=59, microsecond=999999)
    result = await db.execute(
        select(Shift).where(
            Shift.tenant_id == tenant_id,
            Shift.shift_date >= start,
            Shift.shift_date <= end,
        ).order_by(Shift.start_time)
    )
    return list(result.scalars().all())


async def get_shifts_for_staff(
    db: AsyncSession, staff_id: uuid.UUID, start_date: datetime, end_date: datetime
) -> list[Shift]:
    """Get all shifts for a staff member in a date range."""
    result = await db.execute(
        select(Shift).where(
            Shift.staff_id == staff_id,
            Shift.shift_date >= start_date,
            Shift.shift_date <= end_date,
        ).order_by(Shift.shift_date, Shift.start_time)
    )
    return list(result.scalars().all())


async def update_shift(
    db: AsyncSession, shift_id: uuid.UUID, data: dict
) -> Shift:
    """Update shift details."""
    result = await db.execute(select(Shift).where(Shift.id == shift_id))
    shift = result.scalar_one_or_none()
    if not shift:
        raise ValueError("Shift not found")
    for key, value in data.items():
        if value is not None:
            setattr(shift, key, value)
    await db.flush()
    return shift


# ---------------------------------------------------------------------------
# Attendance — Clock In/Out
# ---------------------------------------------------------------------------
async def clock_in(
    db: AsyncSession, tenant_id: uuid.UUID, staff_id: uuid.UUID, notes: str | None = None
) -> Attendance:
    """Record staff clock-in."""
    # Check if already clocked in
    result = await db.execute(
        select(Attendance).where(
            Attendance.staff_id == staff_id,
            Attendance.status == "CLOCKED_IN",
        )
    )
    existing = result.scalar_one_or_none()
    if existing:
        raise ValueError("Staff member already clocked in")

    attendance = Attendance(
        tenant_id=tenant_id,
        staff_id=staff_id,
        clock_in=datetime.now(timezone.utc),
        status="CLOCKED_IN",
        notes=notes,
    )
    db.add(attendance)
    await db.flush()
    return attendance


async def clock_out(
    db: AsyncSession, staff_id: uuid.UUID, notes: str | None = None
) -> Attendance:
    """Record staff clock-out and calculate hours worked."""
    result = await db.execute(
        select(Attendance).where(
            Attendance.staff_id == staff_id,
            Attendance.status == "CLOCKED_IN",
        )
    )
    attendance = result.scalar_one_or_none()
    if not attendance:
        raise ValueError("No active clock-in found for this staff member")

    now = datetime.now(timezone.utc)
    attendance.clock_out = now
    attendance.status = "CLOCKED_OUT"
    if notes:
        attendance.notes = (attendance.notes or "") + f" | Out: {notes}"

    # Calculate hours worked
    duration = now - attendance.clock_in
    hours = Decimal(str(duration.total_seconds() / 3600)).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    attendance.hours_worked = hours

    # Get staff max hours to compute overtime
    staff_result = await db.execute(select(Staff).where(Staff.id == staff_id))
    staff = staff_result.scalar_one_or_none()
    if staff and hours > staff.max_hours_per_day:
        attendance.overtime_hours = hours - staff.max_hours_per_day
    else:
        attendance.overtime_hours = Decimal("0.00")

    await db.flush()
    return attendance


async def get_attendance_for_date(
    db: AsyncSession, tenant_id: uuid.UUID, target_date: datetime
) -> list[Attendance]:
    """Get all attendance records for a date."""
    start = target_date.replace(hour=0, minute=0, second=0, microsecond=0)
    end = target_date.replace(hour=23, minute=59, second=59, microsecond=999999)
    result = await db.execute(
        select(Attendance).where(
            Attendance.tenant_id == tenant_id,
            Attendance.clock_in >= start,
            Attendance.clock_in <= end,
        ).order_by(Attendance.clock_in)
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Performance Metrics
# ---------------------------------------------------------------------------
async def calculate_daily_performance(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    staff_id: uuid.UUID,
    perf_date: datetime,
) -> StaffPerformance:
    """
    Calculate daily performance metrics for a staff member.
    
    Metrics: orders served, revenue generated, avg service time,
    customer rating, on-time delivery percentage.
    """
    start = perf_date.replace(hour=0, minute=0, second=0, microsecond=0)
    end = perf_date.replace(hour=23, minute=59, second=59, microsecond=999999)

    # TODO: Link orders to staff via waiter_id (future enhancement)
    # For now, create placeholder performance record
    perf = StaffPerformance(
        tenant_id=tenant_id,
        staff_id=staff_id,
        performance_date=start,
        orders_served=0,
        total_revenue=Decimal("0.00"),
        avg_service_time_min=Decimal("0.0"),
        on_time_delivery_pct=Decimal("100.0"),
    )
    db.add(perf)
    await db.flush()
    return perf


async def get_staff_leaderboard(
    db: AsyncSession, tenant_id: uuid.UUID, start_date: datetime, end_date: datetime
) -> list[dict]:
    """
    Get staff leaderboard ranked by total orders served.
    """
    result = await db.execute(
        select(StaffPerformance).where(
            StaffPerformance.tenant_id == tenant_id,
            StaffPerformance.performance_date >= start_date,
            StaffPerformance.performance_date <= end_date,
        )
    )
    performances = list(result.scalars().all())

    # Aggregate by staff
    staff_stats: dict[uuid.UUID, dict] = {}
    for p in performances:
        if p.staff_id not in staff_stats:
            staff_stats[p.staff_id] = {
                "staff_id": p.staff_id,
                "total_orders": 0,
                "total_revenue": Decimal("0.00"),
                "ratings": [],
                "on_time_pcts": [],
            }
        stats = staff_stats[p.staff_id]
        stats["total_orders"] += p.orders_served
        stats["total_revenue"] += p.total_revenue
        if p.customer_rating_avg:
            stats["ratings"].append(float(p.customer_rating_avg))
        stats["on_time_pcts"].append(float(p.on_time_delivery_pct))

    # Build leaderboard
    leaderboard = []
    for staff_id, stats in staff_stats.items():
        staff_result = await db.execute(select(Staff).where(Staff.id == staff_id))
        staff = staff_result.scalar_one_or_none()
        if not staff:
            continue

        avg_rating = (
            Decimal(str(sum(stats["ratings"]) / len(stats["ratings"])))
            if stats["ratings"] else None
        )
        avg_on_time = (
            Decimal(str(sum(stats["on_time_pcts"]) / len(stats["on_time_pcts"])))
            if stats["on_time_pcts"] else Decimal("100.0")
        )

        leaderboard.append({
            "staff_id": staff_id,
            "staff_name": staff.name,
            "role": staff.role,
            "total_orders": stats["total_orders"],
            "total_revenue": stats["total_revenue"],
            "avg_rating": avg_rating,
            "on_time_pct": avg_on_time,
            "rank": 0,
        })

    # Sort by orders served (descending) and assign ranks
    leaderboard.sort(key=lambda x: x["total_orders"], reverse=True)
    for i, entry in enumerate(leaderboard):
        entry["rank"] = i + 1

    return leaderboard
