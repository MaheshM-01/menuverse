"""
Cash Shift Management API Router — Staff Float Open/Close & Reconciliation.
"""

from decimal import Decimal
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin
from app.core.tenant import get_current_tenant
from app.db.models import Admin, Tenant
from app.db.session import get_db
from app.services.cash_shift_service import (
    close_cash_shift,
    get_active_shift,
    open_cash_shift,
)

router = APIRouter(prefix="/shifts", tags=["Cash Shifts"])


class OpenShiftRequest(BaseModel):
    opening_float: Decimal = Field(ge=Decimal("0.00"), description="Starting cash float in drawer")


class CloseShiftRequest(BaseModel):
    shift_id: uuid.UUID
    actual_closing: Decimal = Field(ge=Decimal("0.00"), description="Counted physical cash in drawer")
    notes: Optional[str] = None


@router.post("/open")
async def open_shift_endpoint(
    req: OpenShiftRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Open a new cash shift for the logged-in staff member."""
    try:
        shift = await open_cash_shift(db, tenant.id, admin.id, req.opening_float)
        return {
            "status": "opened",
            "shift_id": str(shift.id),
            "opening_float": str(shift.opening_float),
            "opened_at": shift.opened_at.isoformat(),
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/active")
async def get_active_shift_endpoint(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get active cash shift for current staff member."""
    shift = await get_active_shift(db, admin.id, tenant.id)
    if not shift:
        return {"active": False, "shift": None}
    return {
        "active": True,
        "shift": {
            "id": str(shift.id),
            "opening_float": str(shift.opening_float),
            "opened_at": shift.opened_at.isoformat(),
        },
    }


@router.post("/close")
async def close_shift_endpoint(
    req: CloseShiftRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Close cash shift, calculate cash variance, and generate shift report."""
    try:
        shift = await close_cash_shift(db, req.shift_id, req.actual_closing, req.notes)
        return {
            "status": shift.status,
            "shift_id": str(shift.id),
            "opening_float": str(shift.opening_float),
            "expected_closing": str(shift.expected_closing),
            "actual_closing": str(shift.actual_closing),
            "variance": str(shift.variance),
            "notes": shift.notes,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
