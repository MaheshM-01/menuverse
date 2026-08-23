"""
Resilient Redis Client — Auto-falls back to In-Memory Key-Value & PubSub
if Redis server is not running on localhost.
"""

import asyncio
import logging
import time
from collections import defaultdict
from typing import Any

import redis.asyncio as aioredis

from app.core.config import settings

logger = logging.getLogger(__name__)


class InMemoryPubSub:
    """In-memory PubSub channel emulator."""

    def __init__(self, memory_redis: "InMemoryRedis"):
        self.memory_redis = memory_redis
        self.channels: set[str] = set()
        self.queue: asyncio.Queue = asyncio.Queue()

    async def subscribe(self, *channels: str):
        for ch in channels:
            self.channels.add(ch)
            self.memory_redis._subscribers[ch].add(self)

    async def unsubscribe(self, *channels: str):
        for ch in channels:
            self.channels.discard(ch)
            self.memory_redis._subscribers[ch].discard(self)

    async def listen(self):
        while True:
            msg = await self.queue.get()
            yield msg

    async def close(self):
        for ch in list(self.channels):
            self.memory_redis._subscribers[ch].discard(self)
        self.channels.clear()


class InMemoryRedis:
    """Zero-dependency In-Memory Redis Emulator with PubSub & TTL support."""

    def __init__(self):
        self._kv: dict[str, str] = {}
        self._hash: dict[str, dict[str, str]] = defaultdict(dict)
        self._expires: dict[str, float] = {}
        self._subscribers: dict[str, set[InMemoryPubSub]] = defaultdict(set)
        logger.info("⚡ In-Memory Redis Emulator initialized (Local Fallback)")

    def _check_expired(self, key: str) -> bool:
        if key in self._expires:
            if time.time() > self._expires[key]:
                self._kv.pop(key, None)
                self._hash.pop(key, None)
                self._expires.pop(key, None)
                return True
        return False

    async def get(self, key: str) -> str | None:
        if self._check_expired(key):
            return None
        return self._kv.get(key)

    async def set(self, key: str, value: Any, ex: int | None = None) -> bool:
        self._kv[key] = str(value)
        if ex:
            self._expires[key] = time.time() + ex
        elif key in self._expires:
            self._expires.pop(key, None)
        return True

    async def delete(self, *keys: str) -> int:
        count = 0
        for k in keys:
            if k in self._kv:
                del self._kv[k]
                count += 1
            if k in self._hash:
                del self._hash[k]
                count += 1
            self._expires.pop(k, None)
        return count

    async def incr(self, key: str) -> int:
        self._check_expired(key)
        curr = int(self._kv.get(key, 0)) + 1
        self._kv[key] = str(curr)
        return curr

    async def decr(self, key: str) -> int:
        self._check_expired(key)
        curr = max(0, int(self._kv.get(key, 0)) - 1)
        self._kv[key] = str(curr)
        return curr

    async def hset(self, name: str, mapping: dict | None = None, **kwargs) -> int:
        self._check_expired(name)
        data = mapping or kwargs or {}
        for k, v in data.items():
            self._hash[name][k] = str(v)
        return len(data)

    async def hget(self, name: str, key: str) -> str | None:
        if self._check_expired(name):
            return None
        return self._hash.get(name, {}).get(key)

    async def hgetall(self, name: str) -> dict[str, str]:
        if self._check_expired(name):
            return {}
        return dict(self._hash.get(name, {}))

    async def expire(self, name: str, time_sec: int) -> bool:
        self._expires[name] = time.time() + time_sec
        return True

    async def publish(self, channel: str, message: str) -> int:
        subs = list(self._subscribers.get(channel, []))
        for sub in subs:
            await sub.queue.put({"type": "message", "channel": channel, "data": message})
        return len(subs)

    def pubsub(self) -> InMemoryPubSub:
        return InMemoryPubSub(self)

    async def close(self):
        self._kv.clear()
        self._hash.clear()
        self._expires.clear()
        self._subscribers.clear()


# Global Singleton Client
_active_redis: Any = None
_in_memory_instance = InMemoryRedis()


async def get_redis_client() -> Any:
    """
    Return active Redis client. Tries real Redis first,
    gracefully falls back to InMemoryRedis if unavailable.
    """
    global _active_redis
    if _active_redis is not None:
        return _active_redis

    try:
        real_client = aioredis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
            socket_connect_timeout=0.5,
        )
        # Test ping with short timeout
        await asyncio.wait_for(real_client.ping(), timeout=0.5)
        _active_redis = real_client
        logger.info("Connected to Real Redis server at %s", settings.REDIS_URL)
        return _active_redis
    except Exception:
        logger.info("Redis server offline. Using ultra-fast In-Memory Redis fallback.")
        _active_redis = _in_memory_instance
        return _active_redis


async def close_redis_client():
    global _active_redis
    if _active_redis is not None:
        try:
            await _active_redis.close()
        except Exception:
            pass
        _active_redis = None
