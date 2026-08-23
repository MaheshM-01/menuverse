"""
WebSocket Manager — manages 3 channels via Redis Pub/Sub.

Channels:
  - ws:table:{table_id} — per-table customer tracking
  - ws:kitchen — chef kanban feed (all tables)
  - ws:admin/crowd — manager floor plan + crowd control
"""

import asyncio
import json
import logging
from collections import defaultdict

import redis.asyncio as aioredis
from fastapi import WebSocket, WebSocketDisconnect

logger = logging.getLogger(__name__)


class WebSocketManager:
    """
    Manages WebSocket connections and bridges them to Redis Pub/Sub.
    Each connected client subscribes to a Redis channel and receives
    messages in real-time.
    """

    def __init__(self):
        # channel_name -> set of WebSocket connections
        self.connections: dict[str, set[WebSocket]] = defaultdict(set)
        self._pubsub_tasks: dict[str, asyncio.Task] = {}

    async def connect(self, ws: WebSocket, channel: str, redis_url: str) -> None:
        """Accept WebSocket and subscribe to Redis channel."""
        await ws.accept()
        self.connections[channel].add(ws)
        logger.info("WS connected: %s (total: %d)", channel, len(self.connections[channel]))

        # Start Redis subscriber for this channel if not already running
        if channel not in self._pubsub_tasks:
            self._pubsub_tasks[channel] = asyncio.create_task(
                self._redis_subscriber(channel, redis_url)
            )

    def disconnect(self, ws: WebSocket, channel: str) -> None:
        """Remove a disconnected WebSocket."""
        self.connections[channel].discard(ws)
        logger.info("WS disconnected: %s (remaining: %d)", channel, len(self.connections[channel]))

        # Clean up empty channels
        if not self.connections[channel] and channel in self._pubsub_tasks:
            self._pubsub_tasks[channel].cancel()
            del self._pubsub_tasks[channel]

    async def broadcast(self, channel: str, message: str) -> None:
        """Send a message to all connected WebSockets on a channel."""
        dead = set()
        for ws in self.connections.get(channel, set()):
            try:
                await ws.send_text(message)
            except Exception:
                dead.add(ws)

        # Clean up dead connections
        for ws in dead:
            self.connections[channel].discard(ws)

    async def _redis_subscriber(self, channel: str, redis_url: str) -> None:
        """Background task: subscribe to Redis channel and forward to WebSockets."""
        from app.core.redis_client import get_redis_client
        pubsub = None
        try:
            r = await get_redis_client()
            pubsub = r.pubsub()
            await pubsub.subscribe(channel)
            logger.info("Redis subscriber started for channel: %s", channel)

            async for message in pubsub.listen():
                if message["type"] == "message":
                    await self.broadcast(channel, message["data"])

        except asyncio.CancelledError:
            logger.info("Redis subscriber cancelled for channel: %s", channel)
        except Exception as e:
            logger.error("Redis subscriber error for %s: %s", channel, e)
        finally:
            if pubsub:
                try:
                    await pubsub.unsubscribe(channel)
                    if hasattr(pubsub, "close"):
                        await pubsub.close()
                except Exception:
                    pass

    async def shutdown(self) -> None:
        """Cancel all background subscriber tasks."""
        for task in self._pubsub_tasks.values():
            task.cancel()
        self._pubsub_tasks.clear()
        self.connections.clear()


# Singleton instance
ws_manager = WebSocketManager()
