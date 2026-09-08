"""
KDS Service - Kitchen Display System with Dynamic Station Routing.

Provides deterministic and load-balanced station routing,
supporting both DB-backed KitchenStation models and legacy static fallback.
"""

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Dish, Order, OrderItem, OrderStatusLog
from app.db.kot_models import KitchenStation, KOTTicket


# ---------------------------------------------------------------------------
# Default Fallback Stations
# ---------------------------------------------------------------------------
KITCHEN_STATIONS = {
    "hot_kitchen": ["Starters", "Main Course", "Rice", "Chinese", "Continental"],
    "tandoor": ["Tandoor", "Kebab", "Naan", "Roti"],
    "bar": ["Beverages", "Cocktails", "Mocktails", "Alcohol"],
    "dessert": ["Desserts", "Ice Cream", "Sweets"],
    "salad": ["Salad", "Salads", "Raita", "Chutney"],
}


def get_station_for_category(category: str) -> str:
    """Map a dish category to a kitchen station (legacy fallback)."""
    category_lower = category.lower()
    for station, categories in KITCHEN_STATIONS.items():
        if any(cat.lower() in category_lower or category_lower in cat.lower() for cat in categories):
            return station
    return "hot_kitchen"


class StationRouter:
    """
    Rule-Based Station Router with Queue Depth Balancing.
    Follows KOT v3 Architecture Standard.
    """

    async def get_capable_stations(
        self,
        db: AsyncSession,
        dish: Dish,
        tenant_id: uuid.UUID,
    ) -> list[KitchenStation]:
        """Find active stations configured for this dish category."""
        stmt = select(KitchenStation).where(
            and_(
                KitchenStation.tenant_id == tenant_id,
                KitchenStation.is_active == True,
            )
        ).order_by(KitchenStation.display_order)

        result = await db.execute(stmt)
        stations = list(result.scalars().all())

        if not stations:
            return []

        # Find stations matching dish category
        category_name = dish.category.name if dish.category else ""
        matching = []
        for station in stations:
            station_cats = [c.lower() for c in (station.categories or [])]
            if any(c in category_name.lower() or category_name.lower() in c for c in station_cats):
                matching.append(station)

        return matching if matching else [stations[0]]

    async def route_item(
        self,
        db: AsyncSession,
        dish: Dish,
        tenant_id: uuid.UUID,
        redis_client: Any = None,
    ) -> uuid.UUID | None:
        """
        Deterministic decision tree for station routing:
        1. Query matching capable stations.
        2. If only one exists, return its id.
        3. If multiple exist, check queue depths via Redis counters.
        4. If queue depth difference > 3, rebalance to least-loaded.
        5. Otherwise, pick primary station (lowest display_order).
        """
        capable = await self.get_capable_stations(db, dish, tenant_id)
        if not capable:
            return None

        if len(capable) == 1:
            return capable[0].id

        if redis_client:
            try:
                loads = {}
                for s in capable:
                    val = await redis_client.get(f"kot:{tenant_id}:station:{s.id}:queue_depth")
                    loads[s.id] = int(val or 0)

                min_load = min(loads.values())
                max_load = max(loads.values())
                if max_load - min_load > 3:
                    return min(loads, key=loads.get)
            except Exception:
                pass  # Fallback to display order

        return capable[0].id


router_instance = StationRouter()


async def get_station_orders(
    db: AsyncSession,
    station: str,
    tenant_id: uuid.UUID | None = None,
) -> list[dict]:
    """Legacy helper: Get all active orders for a specific station name."""
    query = (
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(Order.status.in_(["CONFIRMED", "COOKING"]))
    )
    if tenant_id:
        query = query.where(Order.tenant_id == tenant_id)
    query = query.order_by(Order.created_at)

    result = await db.execute(query)
    orders = list(result.scalars().all())

    station_orders = []
    for order in orders:
        station_items = []
        for item in order.items:
            dish = item.dish
            if dish and get_station_for_category(dish.category.name if dish.category else "") == station:
                station_items.append({
                    "item_id": str(item.id),
                    "dish_id": str(dish.id),
                    "name": dish.name,
                    "quantity": item.quantity,
                    "status": item.status,
                    "notes": item.special_instructions,
                })
        if station_items:
            station_orders.append({
                "order_id": str(order.id),
                "table_id": order.table_id,
                "status": order.status,
                "created_at": order.created_at.isoformat() if order.created_at else None,
                "items": station_items,
            })
    return station_orders
