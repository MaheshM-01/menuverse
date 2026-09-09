"""
Crowd Service — Rush Mode, Order Pause, Floor Plan, Station Loads.
"""

import time
import uuid

import redis.asyncio as aioredis
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Order, OrderItem, Dish, Table


def _tkey(key: str, tenant_id: uuid.UUID | str | None = None) -> str:
    """Prefix Redis keys with tenant_id for multi-tenant isolation."""
    if tenant_id:
        return f"tenant:{str(tenant_id)}:{key}"
    return key


# ---------- Rush Mode ----------
async def toggle_rush_mode(
    r: aioredis.Redis, enabled: bool, buffer_min: int = 10, tenant_id: uuid.UUID | str | None = None
) -> dict:
    """Toggle rush mode on/off for a tenant. When on, AI ETA gets +buffer_min added."""
    k_active = _tkey("rush_mode:active", tenant_id)
    k_buffer = _tkey("rush_mode:buffer_min", tenant_id)
    if enabled:
        await r.set(k_active, "1")
        await r.set(k_buffer, str(buffer_min))
    else:
        await r.delete(k_active)
        await r.delete(k_buffer)

    return {"rush_mode_active": enabled, "buffer_min": buffer_min if enabled else 0}


async def get_rush_buffer(r: aioredis.Redis, tenant_id: uuid.UUID | str | None = None) -> int:
    """Get current rush mode ETA buffer for a tenant (0 if not active)."""
    k_active = _tkey("rush_mode:active", tenant_id)
    k_buffer = _tkey("rush_mode:buffer_min", tenant_id)
    active = await r.get(k_active)
    if active:
        buf = await r.get(k_buffer)
        return int(buf) if buf else 10
    return 0


# ---------- Order Pause ----------
async def pause_orders(r: aioredis.Redis, duration_min: int, tenant_id: uuid.UUID | str | None = None) -> dict:
    """Pause incoming orders for N minutes for a tenant using Redis TTL. If duration_min <= 0, unpauses."""
    k_paused = _tkey("orders:paused_until", tenant_id)
    if duration_min <= 0:
        await r.delete(k_paused)
        return {"orders_paused": False, "duration_min": 0}

    expiry = int(time.time()) + (duration_min * 60)
    await r.set(k_paused, str(expiry), ex=duration_min * 60)
    return {"orders_paused": True, "duration_min": duration_min}


async def check_orders_paused(r: aioredis.Redis, tenant_id: uuid.UUID | str | None = None) -> tuple[bool, int]:
    """Check if orders are currently paused for a tenant. Returns (is_paused, remaining_seconds)."""
    k_paused = _tkey("orders:paused_until", tenant_id)
    paused_until = await r.get(k_paused)
    if paused_until is None:
        return False, 0

    remaining = int(paused_until) - int(time.time())
    if remaining <= 0:
        return False, 0
    return True, remaining


# ---------- Crowd Status ----------
async def get_crowd_status(r: aioredis.Redis, tenant_id: uuid.UUID | str | None = None) -> dict:
    """Return current crowd control state isolated by tenant."""
    k_active = _tkey("rush_mode:active", tenant_id)
    k_buffer = _tkey("rush_mode:buffer_min", tenant_id)
    rush_active = await r.get(k_active)
    rush_buffer = await r.get(k_buffer)
    paused, remaining = await check_orders_paused(r, tenant_id)

    return {
        "rush_mode_active": rush_active == "1",
        "rush_buffer_min": int(rush_buffer) if rush_buffer else 0,
        "orders_paused": paused,
        "pause_remaining_sec": remaining,
    }


# ---------- Station Loads ----------
async def get_station_loads(db: AsyncSession, tenant_id: uuid.UUID | str | None = None) -> list[dict]:
    """
    Return active item counts grouped by category isolated by tenant.
    """
    stmt = (
        select(
            Dish.category_id,
            func.count(OrderItem.id).label("active_items"),
        )
        .join(OrderItem, OrderItem.dish_id == Dish.id)
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status.in_(["CONFIRMED", "COOKING"]))
    )
    if tenant_id:
        stmt = stmt.where(Order.tenant_id == tenant_id)
    result = await db.execute(stmt.group_by(Dish.category_id))
    rows = result.all()
    return [{"category_id": r.category_id, "active_items": r.active_items} for r in rows]


# ---------- Queue Counter ----------
async def get_active_orders_count(r: aioredis.Redis, tenant_id: uuid.UUID | str | None = None) -> int:
    """Get the current active orders count from Redis for a tenant."""
    k_queue = _tkey("queue:active_orders", tenant_id)
    count = await r.get(k_queue)
    return int(count) if count else 0


async def increment_queue(r: aioredis.Redis, tenant_id: uuid.UUID | str | None = None) -> int:
    """Increment active orders counter for a tenant."""
    k_queue = _tkey("queue:active_orders", tenant_id)
    return await r.incr(k_queue)


async def decrement_queue(r: aioredis.Redis, tenant_id: uuid.UUID | str | None = None) -> int:
    """Decrement active orders counter (min 0) for a tenant."""
    k_queue = _tkey("queue:active_orders", tenant_id)
    val = await r.decr(k_queue)
    if val < 0:
        await r.set(k_queue, "0")
        return 0
    return val
