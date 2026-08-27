"""
Discovery API — Public endpoint for finding restaurants.
ISOLATED ROUTER — Does NOT modify any existing API routes.
"""

from fastapi import APIRouter, Query
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import Depends
from typing import Optional

from app.core.dependencies import get_db
from app.services.discovery_service import discover_restaurants

router = APIRouter(prefix="/discover", tags=["Store Discovery"])


@router.get("/restaurants")
async def search_restaurants(
    lat: Optional[float] = Query(None, description="User latitude"),
    lon: Optional[float] = Query(None, description="User longitude"),
    radius_km: float = Query(10.0, description="Search radius in km"),
    search: Optional[str] = Query(None, description="Restaurant name search"),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """Public API — Discover restaurants nearby or by name."""
    restaurants = await discover_restaurants(
        db=db,
        lat=lat,
        lon=lon,
        radius_km=radius_km,
        search=search,
        limit=limit,
        offset=offset,
    )

    return {
        "restaurants": restaurants,
        "count": len(restaurants),
    }
