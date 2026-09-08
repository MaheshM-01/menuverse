"""
Unit tests for KOT Phase 2: Redis ZSET, Stream Event Bus, and WebSocket Rooms.
"""

import asyncio
import json
import time
import uuid
import pytest
from unittest.mock import AsyncMock, MagicMock

from app.core.redis_client import InMemoryRedis, get_station_ticket_zset_key, get_kot_stream_key
from app.api.websockets import KOTWebSocketManager


@pytest.mark.asyncio
async def test_inmemory_redis_zset_operations():
    """Verify ZSET priority queue with score ordering and GT upgrade."""
    redis = InMemoryRedis()
    key = "kot:test:station:1:tickets"

    # Add 3 tickets with different priority scores
    await redis.zadd(key, {"ticket_1": 10.0, "ticket_2": 50.0, "ticket_3": 30.0})

    # Ascending order
    asc = await redis.zrange(key, 0, -1)
    assert asc == ["ticket_1", "ticket_3", "ticket_2"]

    # Descending order (highest priority first)
    desc = await redis.zrevrange(key, 0, -1)
    assert desc == ["ticket_2", "ticket_3", "ticket_1"]

    # Test gt=True: only upgrade if new score > old score
    # Try updating ticket_2 with a lower score (40 < 50) -> should NOT update
    await redis.zadd(key, {"ticket_2": 40.0}, gt=True)
    desc_after_lower = await redis.zrevrange(key, 0, -1, withscores=True)
    assert dict(desc_after_lower)["ticket_2"] == 50.0

    # Update ticket_2 with higher score (80 > 50) -> should update
    await redis.zadd(key, {"ticket_2": 80.0}, gt=True)
    desc_after_higher = await redis.zrevrange(key, 0, -1, withscores=True)
    assert dict(desc_after_higher)["ticket_2"] == 80.0


@pytest.mark.asyncio
async def test_inmemory_redis_stream_operations():
    """Verify Redis Stream event bus and maxlen capping."""
    redis = InMemoryRedis()
    stream_key = "kot:events:tenant_123"

    # Add 5 events with maxlen=3
    for i in range(5):
        await redis.xadd(stream_key, {"event_type": "TICKET_UPDATE", "index": i}, maxlen=3)

    # Verify stream length capped at 3
    length = await redis.xlen(stream_key)
    assert length == 3

    # Fetch events
    items = await redis.xrange(stream_key)
    assert len(items) == 3
    assert items[-1][1]["index"] == "4"


@pytest.mark.asyncio
async def test_websocket_room_management():
    """Verify WebSocket connect, disconnect, and broadcast in per-station rooms."""
    manager = KOTWebSocketManager()
    room = "ws:kds:station:grill_1"

    ws1 = AsyncMock()
    ws2 = AsyncMock()

    await manager.connect(ws1, room)
    await manager.connect(ws2, room)
    assert len(manager.rooms[room]) == 2

    # Broadcast message
    test_msg = {"event": "TICKET_NEW", "ticket_id": "123"}
    await manager.broadcast_room(room, test_msg)
    ws1.send_json.assert_awaited_once_with(test_msg)
    ws2.send_json.assert_awaited_once_with(test_msg)

    # Disconnect one client
    manager.disconnect(ws1, room)
    assert len(manager.rooms[room]) == 1


@pytest.mark.asyncio
async def test_websocket_two_tier_delta_reconnect():
    """Verify delta replay when disconnect < 5min and gap < 100."""
    manager = KOTWebSocketManager()
    ws = AsyncMock()
    tenant_id = "tenant_abc"

    # Simulate recent disconnect (30s ago) with valid last_event_id
    now = time.time()
    await manager.handle_reconnect(
        ws=ws,
        tenant_id=tenant_id,
        last_event_id="1000-1",
        disconnect_timestamp=now - 30,
    )

    # Should attempt delta sync
    ws.send_json.assert_awaited_once()
    call_arg = ws.send_json.call_args[0][0]
    assert call_arg["type"] == "DELTA_SYNC"
