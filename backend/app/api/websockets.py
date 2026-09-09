"""
WebSocket Hub for KOT & Kitchen Display System.
Manages per-station rooms, expo pass monitor, waiter notifications,
and two-tier delta reconnect synchronization.
"""

import asyncio
import json
import logging
import time
from collections import defaultdict
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from app.core.redis_client import get_redis_client, get_kot_stream_key

logger = logging.getLogger(__name__)


class KOTWebSocketManager:
    """
    Manages WebSocket rooms and distributes Redis Stream/PubSub events to:
    - ws:kds:station:{station_id} -> KDS tablets at specific station
    - ws:kds:expo:{outlet_id}      -> Expo monitor
    - ws:kds:manager:{outlet_id}   -> Manager dashboard
    - ws:waiter:{outlet_id}        -> Waiter POS devices
    - ws:table:{table_id}          -> Customer QR table tracking
    """

    def __init__(self):
        # room_name -> set[WebSocket]
        self.rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._pubsub_tasks: dict[str, asyncio.Task] = {}

    async def connect(self, ws: WebSocket, room_name: str, redis_url: str | None = None):
        await ws.accept()
        self.rooms[room_name].add(ws)
        logger.info("Client connected to room %s (total: %d)", room_name, len(self.rooms[room_name]))

        if room_name not in self._pubsub_tasks or self._pubsub_tasks[room_name].done():
            self._pubsub_tasks[room_name] = asyncio.create_task(self._listen_redis(room_name))

    def disconnect(self, ws: WebSocket, room_name: str):
        self.rooms[room_name].discard(ws)
        logger.info("Client disconnected from room %s (remaining: %d)", room_name, len(self.rooms[room_name]))

    async def broadcast_room(self, room_name: str, message: dict[str, Any]):
        """Broadcast JSON message directly to all active WebSockets in a room."""
        dead_sockets = set()
        for ws in self.rooms.get(room_name, set()):
            try:
                await ws.send_json(message)
            except Exception:
                dead_sockets.add(ws)
        for ws in dead_sockets:
            self.disconnect(ws, room_name)

    async def publish_event(self, tenant_id: str, room_name: str, event_type: str, data: dict[str, Any]):
        """Publish an event to both the room and the Redis Stream."""
        payload = {
            "event_type": event_type,
            "room": room_name,
            "timestamp": time.time(),
            "data": data,
        }
        redis = await get_redis_client()
        # 1. Publish to Redis channel for cross-worker broadcast
        try:
            await redis.publish(room_name, payload)
        except Exception as e:
            logger.warning("Redis publish failed: %s", e)

        # 2. Append to Redis Stream for event bus & delta sync
        try:
            stream_key = get_kot_stream_key(tenant_id)
            await redis.xadd(stream_key, {"event_type": event_type, "data": json.dumps(data)}, maxlen=5000)
        except Exception as e:
            logger.warning("Redis Stream xadd failed: %s", e)

        # 3. Direct local broadcast
        await self.broadcast_room(room_name, payload)

    async def handle_reconnect(
        self,
        ws: WebSocket,
        tenant_id: str,
        last_event_id: str | None,
        disconnect_timestamp: float | None,
    ):
        """
        Two-Tier Reconnect Synchronization:
        - Tier 1: If gap < 100 events & disconnect < 5 minutes -> Stream delta replay
        - Tier 2: Otherwise -> Full state snapshot trigger
        """
        now = time.time()
        redis = await get_redis_client()
        stream_key = get_kot_stream_key(tenant_id)

        try:
            stream_len = await redis.xlen(stream_key)
            is_recent = disconnect_timestamp and (now - disconnect_timestamp < 300)

            if is_recent and stream_len < 100 and last_event_id:
                # Tier 1: Replay delta events
                events = await redis.xrange(stream_key, min=last_event_id)
                await ws.send_json({
                    "type": "DELTA_SYNC",
                    "events_count": len(events),
                    "events": [{"id": e[0], "data": e[1]} for e in events],
                })
            else:
                # Tier 2: Instruct client to request full snapshot
                await ws.send_json({
                    "type": "FULL_SNAPSHOT_REQUIRED",
                    "message": "Gap exceeded delta buffer. Requesting full station reload.",
                })
        except Exception as e:
            logger.error("Delta reconnect failed: %s", e)
            await ws.send_json({"type": "FULL_SNAPSHOT_REQUIRED"})

    async def _listen_redis(self, room_name: str):
        """Bridge Redis PubSub messages to room WebSockets."""
        redis = await get_redis_client()
        pubsub = redis.pubsub()
        await pubsub.subscribe(room_name)
        try:
            async for raw in pubsub.listen():
                if raw["type"] == "message":
                    data = raw["data"]
                    if isinstance(data, str):
                        try:
                            data = json.loads(data)
                        except Exception:
                            pass
                    await self.broadcast_room(room_name, data)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.error("Error in Redis PubSub bridge for %s: %s", room_name, e)
        finally:
            await pubsub.unsubscribe(room_name)
            await pubsub.close()


ws_manager = KOTWebSocketManager()
