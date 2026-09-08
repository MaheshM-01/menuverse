"""
Discovery Service — Find restaurants by location, rating, and deals.
Enhanced with rich data, sorting options, and offers aggregation.
ISOLATED SERVICE — Does NOT modify any existing service.
"""

import math
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import select, func, case
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Tenant, SpecialOffer


async def discover_restaurants(
    db: AsyncSession,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    radius_km: float = 50.0,
    search: Optional[str] = None,
    sort_by: str = "top_rated",  # "nearest", "top_rated", "best_deals"
    limit: int = 20,
    offset: int = 0,
) -> list[dict]:
    """
    Find active restaurants with rich data for the Discover page.
    Returns geolocation, ratings, offers count, and distance.
    """
    query = select(Tenant).where(Tenant.is_active == True)

    if search:
        search_filter = f"%{search}%"
        query = query.where(
            Tenant.name.ilike(search_filter)
            | Tenant.cuisine_tags.ilike(search_filter)
            | Tenant.address.ilike(search_filter)
        )

    query = query.limit(limit).offset(offset)
    result = await db.execute(query)
    tenants = result.scalars().all()

    # Fetch active offers count per tenant (batch query)
    now = datetime.now(timezone.utc)
    offers_query = (
        select(
            SpecialOffer.tenant_id,
            func.count(SpecialOffer.id).label("offer_count"),
        )
        .where(
            SpecialOffer.is_active == True,
            (SpecialOffer.valid_until == None) | (SpecialOffer.valid_until >= now),
        )
        .group_by(SpecialOffer.tenant_id)
    )
    offers_result = await db.execute(offers_query)
    offers_map: dict[str, int] = {}
    for row in offers_result:
        offers_map[str(row.tenant_id)] = row.offer_count

    # Also fetch offer titles for summary (top 3 per tenant)
    offer_titles_query = (
        select(
            SpecialOffer.tenant_id,
            SpecialOffer.title,
        )
        .where(
            SpecialOffer.is_active == True,
            (SpecialOffer.valid_until == None) | (SpecialOffer.valid_until >= now),
        )
        .order_by(SpecialOffer.created_at.desc())
    )
    offer_titles_result = await db.execute(offer_titles_query)
    offer_titles_map: dict[str, list[str]] = {}
    for row in offer_titles_result:
        tid = str(row.tenant_id)
        if tid not in offer_titles_map:
            offer_titles_map[tid] = []
        if len(offer_titles_map[tid]) < 3:
            offer_titles_map[tid].append(row.title)

    restaurants = []
    for t in tenants:
        tid = str(t.id)
        restaurant = {
            "id": tid,
            "name": t.name,
            "slug": t.slug,
            "logo_url": t.logo_url,
            "currency": t.currency,
            "plan_tier": t.plan_tier,
            "latitude": t.latitude,
            "longitude": t.longitude,
            "address": t.address,
            "avg_rating": t.avg_rating or 0.0,
            "total_reviews": t.total_reviews or 0,
            "cuisine_tags": t.cuisine_tags or "",
            "active_offers_count": offers_map.get(tid, 0),
            "offers_summary": offer_titles_map.get(tid, []),
            "menu_url": f"/r/{t.slug}/menu",
            "distance_km": None,
        }

        # Calculate distance if user location provided
        if lat is not None and lon is not None and t.latitude and t.longitude:
            dist = _haversine(lat, lon, float(t.latitude), float(t.longitude))
            if dist <= radius_km:
                restaurant["distance_km"] = round(dist, 1)
            else:
                continue  # Outside radius, skip

        restaurants.append(restaurant)

    # Sort based on sort_by parameter
    if sort_by == "nearest" and lat is not None:
        restaurants.sort(
            key=lambda r: r["distance_km"] if r["distance_km"] is not None else 99999
        )
    elif sort_by == "best_deals":
        restaurants.sort(key=lambda r: r["active_offers_count"], reverse=True)
    elif sort_by == "top_rated":
        restaurants.sort(key=lambda r: (r["avg_rating"], r["total_reviews"]), reverse=True)
    else:
        restaurants.sort(key=lambda r: r["name"])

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
