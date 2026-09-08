"""
Unit tests for Redis-backed idempotency engine.
"""

import pytest
from app.services.idempotency import check_idempotency, save_idempotency_response, IdempotencyConflictError


class MockRedis:
    def __init__(self):
        self.store = {}

    async def get(self, key):
        return self.store.get(key)

    async def set(self, key, val, ex=None):
        self.store[key] = val
        return True


@pytest.mark.asyncio
async def test_idempotency_new_key():
    redis = MockRedis()
    tenant_id = "tenant-123"
    key = "idem-001"

    # First check: returns None and sets PROCESSING
    res = await check_idempotency(tenant_id, key, redis)
    assert res is None
    assert redis.store[f"idempotency:{tenant_id}:{key}"] == "PROCESSING"


@pytest.mark.asyncio
async def test_idempotency_processing_conflict():
    redis = MockRedis()
    tenant_id = "tenant-123"
    key = "idem-002"

    await check_idempotency(tenant_id, key, redis)

    # Second check while PROCESSING raises IdempotencyConflictError
    with pytest.raises(IdempotencyConflictError):
        await check_idempotency(tenant_id, key, redis)


@pytest.mark.asyncio
async def test_idempotency_saved_response():
    redis = MockRedis()
    tenant_id = "tenant-123"
    key = "idem-003"

    await check_idempotency(tenant_id, key, redis)
    saved_payload = {"status": "SUCCESS", "payment_id": "pay-1"}
    await save_idempotency_response(tenant_id, key, saved_payload, redis)

    # Subsequent check returns cached response
    res = await check_idempotency(tenant_id, key, redis)
    assert res == saved_payload
