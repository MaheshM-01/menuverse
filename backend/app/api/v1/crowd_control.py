"""Crowd Control endpoints — Rush Mode, Order Pause, Floor Plan, Station Loads."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db, get_redis
from app.db.models import Admin
from app.schemas.crowd_schema import (
    CrowdStatusResponse,
    PauseOrdersRequest,
    RushModeToggle,
)
from app.schemas.table_schema import FloorPlanResponse, TableStatusResponse
from app.services import crowd_service, table_service

router = APIRouter(prefix="/admin/crowd", tags=["Admin Crowd Control"])


@router.post("/toggle-rush-mode")
async def toggle_rush_mode(
    body: RushModeToggle,
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """Activate/deactivate Rush Mode for this restaurant — adds buffer minutes to all ETAs."""
    result = await crowd_service.toggle_rush_mode(
        redis, enabled=body.enabled, buffer_min=body.buffer_min, tenant_id=admin.tenant_id
    )
    return result


@router.post("/pause-orders")
async def pause_orders(
    body: PauseOrdersRequest,
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """Pause incoming orders for N minutes for this restaurant (TTL-based)."""
    result = await crowd_service.pause_orders(redis, body.duration_min, tenant_id=admin.tenant_id)
    return result


@router.get("/status", response_model=CrowdStatusResponse)
async def get_crowd_status(
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """Get current rush mode and order pause status for this restaurant."""
    return await crowd_service.get_crowd_status(redis, tenant_id=admin.tenant_id)


@router.get("/floor-plan", response_model=FloorPlanResponse)
async def get_floor_plan(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Return this restaurant's tables with real-time color-coded statuses."""
    tables_data = await table_service.get_floor_plan(db, tenant_id=admin.tenant_id)
    table_responses = [TableStatusResponse(**t) for t in tables_data]

    occupied = sum(1 for t in table_responses if t.is_occupied)
    return FloorPlanResponse(
        tables=table_responses,
        total_tables=len(table_responses),
        occupied_count=occupied,
        empty_count=len(table_responses) - occupied,
    )


@router.get("/station-loads")
async def get_station_loads(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Return active item counts per kitchen station (category) for this restaurant."""
    loads = await crowd_service.get_station_loads(db, tenant_id=admin.tenant_id)
    return {"stations": loads}
