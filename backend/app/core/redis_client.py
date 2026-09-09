"""
Resilient Redis Client — Auto-falls back to In-Memory Key-Value, ZSET, Streams & PubSub
if Redis server is not running on localhost.
Supports KOT Phase 2 Priority Queues and Event Streams.
"""

import asyncio
import json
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


class InMemoryPipeline:
    """In-memory Redis pipeline emulator."""

    def __init__(self, memory_redis: "InMemoryRedis"):
        self.memory_redis = memory_redis
        self.commands = []

    def hincrby(self, name: str, key: str, amount: int = 1):
        self.commands.append(("hincrby", (name, key, amount)))
        return self

    def incr(self, key: str):
        self.commands.append(("incr", (key,)))
        return self

    def set(self, key: str, value: Any, ex: int | None = None):
        self.commands.append(("set", (key, value, ex)))
        return self

    def delete(self, *keys: str):
        self.commands.append(("delete", keys))
        return self

    async def execute(self):
        results = []
        for cmd, args in self.commands:
            fn = getattr(self.memory_redis, cmd)
            res = await fn(*args)
            results.append(res)
        self.commands.clear()
        return results


class InMemoryRedis:
    """
    In-memory replacement for Redis with Strings, Hashes, ZSETs, Streams, and PubSub.
    """

    def __init__(self):
        self._store: dict[str, Any] = {}
        self._expires: dict[str, float] = {}
        self._subscribers: dict[str, set[InMemoryPubSub]] = defaultdict(set)
        self._hashes: dict[str, dict[str, str]] = defaultdict(dict)
        # ZSET: key -> dict[member_str, float_score]
        self._zsets: dict[str, dict[str, float]] = defaultdict(dict)
        # Streams: key -> list[tuple[id, dict]]
        self._streams: dict[str, list[tuple[str, dict]]] = defaultdict(list)
        self._stream_seq = 0

    def _check_expired(self, key: str) -> bool:
        if key in self._expires and time.time() > self._expires[key]:
            self.delete(key)
            return True
        return False

    async def get(self, key: str) -> str | None:
        if self._check_expired(key):
            return None
        return self._store.get(key)

    async def set(self, key: str, value: Any, ex: int | None = None) -> bool:
        self._store[key] = str(value)
        if ex:
            self._expires[key] = time.time() + ex
        elif key in self._expires:
            del self._expires[key]
        return True

    async def setex(self, key: str, time_sec: int, value: Any) -> bool:
        return await self.set(key, value, ex=time_sec)

    async def delete(self, *keys: str) -> int:
        count = 0
        for k in keys:
            if k in self._store:
                del self._store[k]
                count += 1
            if k in self._expires:
                del self._expires[k]
            if k in self._hashes:
                del self._hashes[k]
                count += 1
            if k in self._zsets:
                del self._zsets[k]
                count += 1
            if k in self._streams:
                del self._streams[k]
                count += 1
        return count

    async def incr(self, key: str) -> int:
        self._check_expired(key)
        val = int(self._store.get(key, 0)) + 1
        self._store[key] = str(val)
        return val

    async def decr(self, key: str) -> int:
        self._check_expired(key)
        val = int(self._store.get(key, 0)) - 1
        self._store[key] = str(val)
        return val

    async def hset(self, name: str, key: str | None = None, value: str | None = None, mapping: dict | None = None) -> int:
        count = 0
        h = self._hashes[name]
        if mapping:
            for k, v in mapping.items():
                h[str(k)] = str(v)
                count += 1
        elif key is not None and value is not None:
            h[str(key)] = str(value)
            count = 1
        return count

    async def hget(self, name: str, key: str) -> str | None:
        return self._hashes.get(name, {}).get(str(key))

    async def hgetall(self, name: str) -> dict[str, str]:
        return dict(self._hashes.get(name, {}))

    async def expire(self, key: str, seconds: int) -> bool:
        if key in self._store or key in self._hashes or key in self._zsets or key in self._streams:
            self._expires[key] = time.time() + seconds
            return True
        return False

    async def ping(self) -> bool:
        return True

    async def ttl(self, key: str) -> int:
        if self._check_expired(key):
            return -2
        if (
            key not in self._store
            and key not in self._hashes
            and key not in self._zsets
            and key not in self._streams
        ):
            return -2
        if key in self._expires:
            rem = int(self._expires[key] - time.time())
            return max(rem, 0)
        return -1

    async def hincrby(self, name: str, key: str, amount: int = 1) -> int:
        h = self._hashes[name]
        val = int(h.get(str(key), 0)) + amount
        h[str(key)] = str(val)
        return val

    def pipeline(self) -> "InMemoryPipeline":
        return InMemoryPipeline(self)

    async def eval(self, script: str, numkeys: int, *keys_and_args: Any) -> Any:
        # Atomic evaluation simulation for OTP verification
        if "LUA_VERIFY_OTP" in script or "otp_hash" in script or "cjson" in script:
            if not keys_and_args:
                return json.dumps({"status": "EXPIRED"})
            key = str(keys_and_args[0])
            provided_hash = str(keys_and_args[1]) if len(keys_and_args) > 1 else ""
            raw = await self.get(key)
            if not raw:
                return json.dumps({"status": "EXPIRED"})
            try:
                obj = json.loads(raw)
            except Exception:
                return json.dumps({"status": "EXPIRED"})

            if obj.get("attempts", 0) >= 3:
                await self.delete(key)
                return json.dumps({"status": "LOCKED"})

            if obj.get("otp_hash") != provided_hash:
                obj["attempts"] = obj.get("attempts", 0) + 1
                rem_ttl = await self.ttl(key)
                await self.set(key, json.dumps(obj), ex=max(rem_ttl, 1))
                return json.dumps({"status": "INVALID", "attempts": obj["attempts"]})

            session_id = obj.get("session_id")
            await self.delete(key)
            return json.dumps({"status": "VERIFIED", "session_id": session_id})

        return None

    # --- ZSET Methods (KOT Priority Queues) ---
    async def zadd(self, name: str, mapping: dict[str, float], gt: bool = False) -> int:
        """Add members to sorted set. Supports gt (greater-than) priority upgrade."""
        z = self._zsets[name]
        added = 0
        for member, score in mapping.items():
            mem_str = str(member)
            sc = float(score)
            if gt and mem_str in z:
                if sc > z[mem_str]:
                    z[mem_str] = sc
                    added += 1
            else:
                z[mem_str] = sc
                added += 1
        return added

    async def zrange(self, name: str, start: int = 0, end: int = -1, withscores: bool = False, desc: bool = False) -> list:
        z = self._zsets.get(name, {})
        sorted_items = sorted(z.items(), key=lambda item: item[1], reverse=desc)
        if end == -1 or end >= len(sorted_items):
            slice_items = sorted_items[start:]
        else:
            slice_items = sorted_items[start:end + 1]

        if withscores:
            return slice_items
        return [item[0] for item in slice_items]

    async def zrevrange(self, name: str, start: int = 0, end: int = -1, withscores: bool = False) -> list:
        return await self.zrange(name, start=start, end=end, withscores=withscores, desc=True)

    async def zcard(self, name: str) -> int:
        return len(self._zsets.get(name, {}))

    async def zrem(self, name: str, *members: str) -> int:
        z = self._zsets.get(name, {})
        removed = 0
        for m in members:
            if str(m) in z:
                del z[str(m)]
                removed += 1
        return removed

    # --- Stream Methods (KOT Event Bus) ---
    async def xadd(self, name: str, fields: dict[str, Any], maxlen: int | None = None) -> str:
        self._stream_seq += 1
        entry_id = f"{int(time.time() * 1000)}-{self._stream_seq}"
        stream = self._streams[name]
        stream.append((entry_id, {str(k): str(v) for k, v in fields.items()}))
        if maxlen and len(stream) > maxlen:
            self._streams[name] = stream[-maxlen:]
        return entry_id

    async def xlen(self, name: str) -> int:
        return len(self._streams.get(name, []))

    async def xrange(self, name: str, min: str = "-", max: str = "+", count: int | None = None) -> list:
        stream = self._streams.get(name, [])
        items = stream
        if count is not None:
            items = items[:count]
        return items

    async def publish(self, channel: str, message: Any) -> int:
        subscribers = list(self._subscribers.get(channel, []))
        msg_payload = {
            "type": "message",
            "channel": channel,
            "data": message if isinstance(message, str) else json.dumps(message),
        }
        for sub in subscribers:
            await sub.queue.put(msg_payload)
        return len(subscribers)

    def pubsub(self) -> InMemoryPubSub:
        return InMemoryPubSub(self)

    async def close(self):
        self._store.clear()
        self._expires.clear()
        self._hashes.clear()
        self._zsets.clear()
        self._streams.clear()


# ---------------------------------------------------------------------------
# KOT Key Pattern Helpers
# ---------------------------------------------------------------------------
def get_station_ticket_zset_key(tenant_id: Any, station_id: Any) -> str:
    return f"kot:{tenant_id}:station:{station_id}:tickets"

def get_station_queue_depth_key(tenant_id: Any, station_id: Any) -> str:
    return f"kot:{tenant_id}:station:{station_id}:queue_depth"

def get_kot_stream_key(tenant_id: Any) -> str:
    return f"kot:events:{tenant_id}"

def get_86_list_key(tenant_id: Any) -> str:
    return f"menu:{tenant_id}:availability"

def get_printer_health_key(tenant_id: Any, station_id: Any) -> str:
    return f"printer:{tenant_id}:station:{station_id}:health"

def get_debounce_key(chef_id: Any, ticket_id: Any) -> str:
    return f"debounce:chef:{chef_id}:ticket:{ticket_id}"


_client_instance: Any = None


async def get_redis_client() -> Any:
    global _client_instance
    if _client_instance is not None:
        return _client_instance

    try:
        real_client = aioredis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
            socket_timeout=1.0,
            socket_connect_timeout=1.0,
        )
        await real_client.ping()
        logger.info("Connected to Redis server at %s", settings.REDIS_URL)
        _client_instance = real_client
        return _client_instance
    except Exception as exc:
        logger.warning(
            "Could not connect to Redis (%s). Falling back to InMemoryRedis with ZSET & Streams.",
            exc,
        )
        _client_instance = InMemoryRedis()
        return _client_instance


async def close_redis_client():
    global _client_instance
    if _client_instance:
        await _client_instance.close()
        _client_instance = None
