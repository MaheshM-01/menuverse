"""
Crowd Service — Rush Mode, Order Pause, Floor Plan, Station Loads.
"""

import time

import redis.asyncio as aioredis
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Order, OrderItem, Dish, Table


# ---------- Rush Mode ----------
async def toggle_rush_mode(
    r: aioredis.Redis, enabled: bool, buffer_min: int = 10
) -> dict:
    """Toggle rush mode on/off. When on, AI ETA gets +buffer_min added."""
    if enabled:
        await r.set("rush_mode:active", "1")
        await r.set("rush_mode:buffer_min", str(buffer_min))
    else:
        await r.delete("rush_mode:active")
        await r.delete("rush_mode:buffer_min")

    return {"rush_mode_active": enabled, "buffer_min": buffer_min if enabled else 0}


async def get_rush_buffer(r: aioredis.Redis) -> int:
    """Get current rush mode ETA buffer (0 if not active)."""
    active = await r.get("rush_mode:active")
    if active:
        buf = await r.get("rush_mode:buffer_min")
        return int(buf) if buf else 10
    return 0


# ---------- Order Pause ----------
async def pause_orders(r: aioredis.Redis, duration_min: int) -> dict:
    """Pause incoming orders for N minutes using Redis TTL."""
    expiry = int(time.time()) + (duration_min * 60)
    await r.set("orders:paused_until", str(expiry), ex=duration_min * 60)
    return {"orders_paused": True, "duration_min": duration_min}


async def check_orders_paused(r: aioredis.Redis) -> tuple[bool, int]:
    """Check if orders are currently paused. Returns (is_paused, remaining_seconds)."""
    paused_until = await r.get("orders:paused_until")
    if paused_until is None:
        return False, 0

    remaining = int(paused_until) - int(time.time())
    if remaining <= 0:
        return False, 0
    return True, remaining


# ---------- Crowd Status ----------
async def get_crowd_status(r: aioredis.Redis) -> dict:
    """Return current crowd control state."""
    rush_active = await r.get("rush_mode:active")
    rush_buffer = await r.get("rush_mode:buffer_min")
    paused, remaining = await check_orders_paused(r)

    return {
        "rush_mode_active": rush_active == "1",
        "rush_buffer_min": int(rush_buffer) if rush_buffer else 0,
        "orders_paused": paused,
        "pause_remaining_sec": remaining,
    }


# ---------- Station Loads ----------
async def get_station_loads(db: AsyncSession) -> list[dict]:
    """
    Return active item counts grouped by category (kitchen station proxy).
    """
    result = await db.execute(
        select(
            Dish.category_id,
            func.count(OrderItem.id).label("active_items"),
        )
        .join(OrderItem, OrderItem.dish_id == Dish.id)
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status.in_(["CONFIRMED", "COOKING"]))
        .group_by(Dish.category_id)
    )
    rows = result.all()
    return [{"category_id": r.category_id, "active_items": r.active_items} for r in rows]


# ---------- Queue Counter ----------
async def get_active_orders_count(r: aioredis.Redis) -> int:
    """Get the current active orders count from Redis."""
    count = await r.get("queue:active_orders")
    return int(count) if count else 0


async def increment_queue(r: aioredis.Redis) -> int:
    """Increment active orders counter."""
    return await r.incr("queue:active_orders")


async def decrement_queue(r: aioredis.Redis) -> int:
    """Decrement active orders counter (min 0)."""
    val = await r.decr("queue:active_orders")
    if val < 0:
        await r.set("queue:active_orders", "0")
        return 0
    return val
