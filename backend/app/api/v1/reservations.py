"""
Table Reservations & Pre-Booking API Router.
"""

import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.services.reservations_service import ReservationsService

router = APIRouter(prefix="/api/v1/reservations", tags=["reservations"])


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------
class CreateReservationRequest(BaseModel):
    tenant_slug: str
    customer_name: str
    customer_phone: str
    reservation_datetime: datetime
    party_size: int = 2
    table_id: int | None = None
    pre_order_json: dict | None = None
    notes: str | None = None


# ---------------------------------------------------------------------------
# Customer: Create Pre-Booking Reservation
# ---------------------------------------------------------------------------
@router.post("")
async def create_reservation(
    req: CreateReservationRequest,
    db: AsyncSession = Depends(get_db),
):
    """Customer: Pre-book table + advance menu ordering."""
    from app.services.tenant_service import TenantOnboardingService

    tenant = await TenantOnboardingService.get_tenant_by_slug(db, req.tenant_slug)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    tenant_id = uuid.UUID(tenant["tenant_id"])
    result = await ReservationsService.create_reservation(
        db=db,
        tenant_id=tenant_id,
        customer_name=req.customer_name,
        customer_phone=req.customer_phone,
        reservation_datetime=req.reservation_datetime,
        party_size=req.party_size,
        table_id=req.table_id,
        pre_order_json=req.pre_order_json,
        notes=req.notes,
    )
    await db.commit()
    return {"status": "success", "reservation": result}


# ---------------------------------------------------------------------------
# Admin: List Reservations
# ---------------------------------------------------------------------------
@router.get("/admin/{tenant_id}")
async def list_reservations(
    tenant_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Admin: View all pre-bookings."""
    reservations = await ReservationsService.list_reservations(
        db, uuid.UUID(tenant_id)
    )
    return {"reservations": reservations}
