"""
KDS API — Kitchen Display System Endpoints.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db
from app.core.tenant import get_current_tenant
from app.db.models import Tenant
from app.services import kds_service

router = APIRouter(prefix="/api/v1/kds", tags=["Kitchen Display System"])


@router.get("/stations/{station}")
async def get_station_orders(
    station: str,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get all active orders for a kitchen station."""
    return await kds_service.get_station_orders(db, station, tenant.id)


@router.get("/summary")
async def get_kds_summary(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get overview of all kitchen stations."""
    return await kds_service.get_kds_summary(db, tenant.id)


@router.post("/stations/{station}/orders/{order_id}/ready")
async def mark_station_ready(
    station: str,
    order_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    """Mark all items for a station as ready."""
    try:
        result = await kds_service.mark_station_items_ready(db, order_id, station)
        await db.commit()
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
