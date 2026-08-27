"""
Discovery Service — Find restaurants by location and cuisine.
ISOLATED SERVICE — Does NOT modify any existing service.
"""

import uuid
import math
from typing import Optional
from sqlalchemy import select, func, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Tenant


async def discover_restaurants(
    db: AsyncSession,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    radius_km: float = 10.0,
    cuisine: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 20,
    offset: int = 0,
) -> list[dict]:
    """
    Find active restaurants, optionally filtered by location and search.
    Uses Haversine formula for distance calculation.
    """
    query = select(Tenant).where(Tenant.is_active == True)

    if search:
        query = query.where(Tenant.name.ilike(f"%{search}%"))

    query = query.order_by(Tenant.name).limit(limit).offset(offset)

    result = await db.execute(query)
    tenants = result.scalars().all()

    restaurants = []
    for t in tenants:
        restaurant = {
            "id": str(t.id),
            "name": t.name,
            "slug": t.slug,
            "logo_url": t.logo_url,
            "currency": t.currency,
            "plan_tier": t.plan_tier,
            "menu_url": f"/r/{t.slug}/menu",
        }

        # If tenant has lat/lon and user provided lat/lon, calculate distance
        if lat is not None and lon is not None:
            # Try to get lat/lon from tenant (if columns exist)
            try:
                t_lat = getattr(t, "latitude", None)
                t_lon = getattr(t, "longitude", None)
                if t_lat and t_lon:
                    dist = _haversine(lat, lon, float(t_lat), float(t_lon))
                    if dist <= radius_km:
                        restaurant["distance_km"] = round(dist, 1)
                    else:
                        continue  # Outside radius
                else:
                    restaurant["distance_km"] = None
            except Exception:
                restaurant["distance_km"] = None

        restaurants.append(restaurant)

    return restaurants


def _haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance in km between two lat/lon points."""
    R = 6371  # Earth's radius in km
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c
