"""
Redis Idempotency Engine — Prevents Duplicate Requests & Double Payments.

Stores idempotency keys in Redis with 24-hour TTL and 'PROCESSING' conflict guard.
Includes soft fallback if Redis connection is unavailable.
"""

import json
import logging
from typing import Any, Optional

from app.core.dependencies import get_redis

logger = logging.getLogger(__name__)


class IdempotencyConflictError(Exception):
    """Raised when a request with the same idempotency key is currently processing."""
    pass


async def check_idempotency(tenant_id: str, key: str, redis_client: Any = None) -> Optional[dict]:
    """
    Check if a key has already been processed or is processing.

    Returns:
      - dict: Cached response if already processed
      - None: If key is new (marks as PROCESSING)

    Raises:
      - IdempotencyConflictError if request is currently processing.
    """
    if not key:
        return None

    if redis_client is None:
        redis_client = await get_redis()

    if not redis_client:
        logger.warning("Redis instance unavailable; skipping idempotency check")
        return None

    cache_key = f"idempotency:{tenant_id}:{key}"

    try:
        cached = await redis_client.get(cache_key)
        if cached:
            val = cached if isinstance(cached, str) else cached.decode("utf-8")
            if val == "PROCESSING":
                raise IdempotencyConflictError("Duplicate payment request currently in progress")
            return json.loads(val)

        # Mark as PROCESSING with 24-hour TTL (86400s)
        await redis_client.set(cache_key, "PROCESSING", ex=86400)
        return None

    except IdempotencyConflictError:
        raise
    except Exception as e:
        logger.error(f"Redis error during idempotency check: {e}")
        return None


async def save_idempotency_response(tenant_id: str, key: str, response_data: dict, redis_client: Any = None) -> None:
    """Save the final response payload for an idempotency key."""
    if not key:
        return

    if redis_client is None:
        redis_client = await get_redis()

    if not redis_client:
        return

    cache_key = f"idempotency:{tenant_id}:{key}"
    try:
        await redis_client.set(cache_key, json.dumps(response_data), ex=86400)
    except Exception as e:
        logger.error(f"Failed to save idempotency response in Redis: {e}")
