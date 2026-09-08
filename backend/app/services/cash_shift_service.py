"""
Cash Shift Service — Staff Float Open/Close & Shift Verification.
"""

import logging
import uuid
from decimal import Decimal
from typing import Optional
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import CashShift, Payment
from app.services.gateways import PaymentStatus

logger = logging.getLogger(__name__)


async def open_cash_shift(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    staff_id: uuid.UUID,
    opening_float: Decimal,
) -> CashShift:
    """Open a new cash float shift for a staff member."""
    # Check if staff already has an open shift
    existing = await db.execute(
        select(CashShift).where(
            CashShift.tenant_id == tenant_id,
            CashShift.staff_id == staff_id,
            CashShift.status == "OPEN",
        )
    )
    if existing.scalar_one_or_none():
        raise ValueError("Staff member already has an active open cash shift")

    shift = CashShift(
        tenant_id=tenant_id,
        staff_id=staff_id,
        opening_float=opening_float,
        status="OPEN",
    )
    db.add(shift)
    await db.commit()
    await db.refresh(shift)
    logger.info(f"Opened cash shift for staff {staff_id} with float ₹{opening_float}")
    return shift


async def get_active_shift(
    db: AsyncSession,
    staff_id: uuid.UUID,
    tenant_id: uuid.UUID,
) -> Optional[CashShift]:
    """Get currently active open shift for staff member."""
    result = await db.execute(
        select(CashShift).where(
            CashShift.tenant_id == tenant_id,
            CashShift.staff_id == staff_id,
            CashShift.status == "OPEN",
        )
    )
    return result.scalar_one_or_none()


async def close_cash_shift(
    db: AsyncSession,
    shift_id: uuid.UUID,
    actual_closing: Decimal,
    notes: Optional[str] = None,
) -> CashShift:
    """Close a cash shift and compute variance against cash payments collected."""
    result = await db.execute(select(CashShift).where(CashShift.id == shift_id))
    shift = result.scalar_one_or_none()
    if not shift or shift.status != "OPEN":
        raise ValueError("Active shift not found")

    # Sum all cash payments verified by this staff during shift duration
    cash_payments = await db.execute(
        select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(
            Payment.tenant_id == shift.tenant_id,
            Payment.verified_by == shift.staff_id,
            Payment.payment_method == "CASH",
            Payment.status == PaymentStatus.SUCCESS.value,
            Payment.created_at >= shift.opened_at,
        )
    )
    cash_collected = cash_payments.scalar() or Decimal("0.00")
    expected_closing = shift.opening_float + cash_collected
    variance = actual_closing - expected_closing

    shift.expected_closing = expected_closing
    shift.actual_closing = actual_closing
    shift.variance = variance
    shift.notes = notes
    shift.status = "CLOSED" if abs(variance) < Decimal("0.01") else "DISCREPANCY"
    shift.closed_at = func.now()

    await db.commit()
    await db.refresh(shift)
    logger.info(f"Closed cash shift {shift_id}: expected=₹{expected_closing}, actual=₹{actual_closing}, variance=₹{variance}")
    return shift
