"""
Table PIN Security — Server-Signed Tokens, Epoch Invalidation, and Per-IP Lockout.
Guarantees zero client spoofing, zero DoS to table companions, and instant invalidation on turnover.
"""

import base64
import hashlib
import hmac
import json
import logging
import time
import uuid
from typing import Any, Dict
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import Table

logger = logging.getLogger(__name__)


def _sign_payload(payload_bytes: bytes) -> str:
    key = settings.JWT_SECRET_KEY.encode("utf-8")
    return hmac.new(key, payload_bytes, hashlib.sha256).hexdigest()


def generate_pin_token(
    tenant_id: uuid.UUID | str,
    table_id: int,
    session_token: str,
    pin_epoch: int,
    ttl_seconds: int = 28800,  # 8 hours
) -> str:
    """
    Generate a server-signed PIN token embedding table_id, session_token, and pin_epoch.
    Format: base64(payload_json).signature
    """
    now = int(time.time())
    payload: Dict[str, Any] = {
        "tenant_id": str(tenant_id),
        "table_id": table_id,
        "session_token": session_token,
        "pin_epoch": pin_epoch,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    payload_json = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_json).decode("utf-8").rstrip("=")
    sig = _sign_payload(payload_json)
    return f"{payload_b64}.{sig}"


def verify_pin_token(
    pin_token: str | None,
    table_id: int,
    session_token: str,
    current_pin_epoch: int,
) -> bool:
    """
    Verify HMAC signature, table_id, session_token, expiration, and pin_epoch.
    Returns True if valid; False if tampered, expired, or invalidated by PIN rotation.
    """
    if not pin_token or "." not in pin_token:
        return False

    parts = pin_token.split(".", 1)
    if len(parts) != 2:
        return False

    payload_b64, provided_sig = parts
    # Pad base64 string
    padding = len(payload_b64) % 4
    if padding:
        payload_b64 += "=" * (4 - padding)

    try:
        payload_bytes = base64.urlsafe_b64decode(payload_b64)
        expected_sig = _sign_payload(payload_bytes)
        if not hmac.compare_digest(expected_sig, provided_sig):
            logger.warning("[PIN_SECURITY] Invalid HMAC signature on PIN token")
            return False

        data = json.loads(payload_bytes.decode("utf-8"))
    except Exception as e:
        logger.warning(f"[PIN_SECURITY] Malformed PIN token: {e}")
        return False

    now = int(time.time())
    # 1. Check expiration
    if data.get("exp", 0) < now:
        logger.warning("[PIN_SECURITY] Expired PIN token")
        return False

    # 2. Check table_id
    if data.get("table_id") != table_id:
        logger.warning(f"[PIN_SECURITY] Table mismatch: token={data.get('table_id')}, expected={table_id}")
        return False

    # 3. Check session_token
    if data.get("session_token") != session_token:
        logger.warning("[PIN_SECURITY] Session token mismatch on PIN token")
        return False

    # 4. Check pin_epoch (Instant invalidation on table turnover rotation)
    token_epoch = data.get("pin_epoch", 0)
    if token_epoch < current_pin_epoch:
        logger.warning(
            f"[PIN_SECURITY] Stale PIN token: token_epoch={token_epoch} < current_pin_epoch={current_pin_epoch}"
        )
        return False

    return True


async def check_and_increment_pin_ip_rate_limit(
    redis,
    tenant_id: uuid.UUID | str,
    table_id: int,
    client_ip: str,
) -> None:
    """
    Checks per-IP failure count. 5 fails -> 15 min lock (HTTP 429).
    Lockout is strictly scoped to client_ip so legitimate companions at Table 4 are NOT blocked (Zero DoS).
    """
    if not redis:
        return

    key = f"pin_attempts:{tenant_id}:{table_id}:{client_ip}"
    try:
        attempts_str = await redis.get(key)
        attempts = int(attempts_str) if attempts_str else 0
        if attempts >= 5:
            ttl = await redis.ttl(key)
            wait_seconds = max(ttl, 1) if ttl > 0 else 900
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed PIN attempts from this device. Please wait {wait_seconds}s or ask staff.",
                headers={"Retry-After": str(wait_seconds)},
            )
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"[PIN_RATE_LIMIT] Redis check error: {e}")


async def record_failed_pin_attempt(
    redis,
    tenant_id: uuid.UUID | str,
    table_id: int,
    client_ip: str,
) -> int:
    """Increment failed attempts for client_ip at table with 900s TTL."""
    if not redis:
        return 1

    key = f"pin_attempts:{tenant_id}:{table_id}:{client_ip}"
    try:
        new_count = await redis.incr(key)
        if new_count == 1:
            await redis.expire(key, 900)  # 15 minutes
        if new_count >= 5:
            # Publish alert to staff dashboard
            alert_payload = json.dumps({
                "event": "PIN_ABUSE_LOCKOUT",
                "table_id": table_id,
                "client_ip": client_ip,
                "attempts": new_count,
            })
            await redis.publish("ws:admin/alerts", alert_payload)
            try:
                from app.services.metrics_service import MetricsService
                await MetricsService.record_pin_brute_force_blocked(redis, tenant_id, table_id, client_ip)
            except Exception:
                pass
            ttl = await redis.ttl(key)
            wait_seconds = max(ttl, 1) if ttl > 0 else 900
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed PIN attempts from this device. Please wait {wait_seconds}s or ask staff.",
                headers={"Retry-After": str(wait_seconds)},
            )
        return new_count
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"[PIN_RATE_LIMIT] Redis record error: {e}")
        return 1


async def reset_pin_rate_limit(
    redis,
    tenant_id: uuid.UUID | str,
    table_id: int,
    client_ip: str,
) -> None:
    """Reset attempt counter upon successful PIN verification."""
    if not redis:
        return
    key = f"pin_attempts:{tenant_id}:{table_id}:{client_ip}"
    try:
        await redis.delete(key)
    except Exception:
        pass


def verify_table_pin_constant_time(table: Table, input_pin: str) -> bool:
    """Constant-time comparison against table.current_pin."""
    if not table or not table.current_pin or not input_pin:
        return False
    return hmac.compare_digest(
        table.current_pin.strip().encode("utf-8"),
        input_pin.strip().encode("utf-8"),
    )
