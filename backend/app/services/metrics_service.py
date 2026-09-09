"""
Metrics & Observability Service — Anti-Abuse, OTP dispatch counters, and SMS spend anomaly detection.
Tracks Prometheus-compatible metrics and Redis counters.
"""

import json
import logging
import time
import uuid
from decimal import Decimal
from typing import Any, Dict

from app.core.config import settings

logger = logging.getLogger("menukit.metrics")

# Estimated cost per SMS in INR (approx TRAI standard commercial SMS rate)
SMS_COST_PER_MSG_INR = Decimal("0.25")
DAILY_SMS_BUDGET_INR = Decimal("500.00")


class MetricsService:
    @staticmethod
    async def record_otp_dispatch(
        redis,
        tenant_id: uuid.UUID | str,
        channel: str,
        client_ip: str = "127.0.0.1",
    ) -> None:
        """
        Record OTP dispatch metric.
        Increments channel counter and computes running estimated SMS spend.
        """
        if not redis:
            return

        tid = str(tenant_id)
        today = time.strftime("%Y-%m-%d")
        pipe = redis.pipeline()

        # 1. Total dispatches per channel
        pipe.hincrby(f"metrics:otp_dispatched:{tid}:{today}", channel.upper(), 1)

        # 2. Track daily SMS spend if SMS channel
        if channel.upper() == "SMS":
            pipe.incr(f"metrics:sms_count:{tid}:{today}")

        try:
            results = await pipe.execute()
            if channel.upper() == "SMS" and results and len(results) >= 2:
                daily_sms_count = results[1]
                estimated_spend = Decimal(daily_sms_count) * SMS_COST_PER_MSG_INR
                if estimated_spend > DAILY_SMS_BUDGET_INR:
                    # Cost anomaly alert trigger
                    alert_payload = json.dumps({
                        "event": "SMS_SPEND_ANOMALY",
                        "tenant_id": tid,
                        "date": today,
                        "daily_sms_count": daily_sms_count,
                        "estimated_spend_inr": float(estimated_spend),
                        "budget_threshold_inr": float(DAILY_SMS_BUDGET_INR),
                        "alert": "Daily SMS spend exceeded budget threshold. Check for SMS pumping attacks!",
                    })
                    await redis.publish("ws:admin/alerts", alert_payload)
                    logger.warning(f"[METRICS_ALERT] SMS Spend Anomaly detected for tenant {tid}: Rs.{estimated_spend}")
        except Exception as e:
            logger.warning(f"[METRICS] Error recording OTP dispatch metric: {e}")

    @staticmethod
    async def record_otp_verified(
        redis,
        tenant_id: uuid.UUID | str,
    ) -> None:
        """Record successful OTP verification."""
        if not redis:
            return
        tid = str(tenant_id)
        today = time.strftime("%Y-%m-%d")
        try:
            await redis.incr(f"metrics:otp_verified:{tid}:{today}")
        except Exception as e:
            logger.warning(f"[METRICS] Error recording OTP verified metric: {e}")

    @staticmethod
    async def record_pin_brute_force_blocked(
        redis,
        tenant_id: uuid.UUID | str,
        table_id: int,
        client_ip: str,
    ) -> None:
        """Record a brute force PIN block event."""
        if not redis:
            return
        tid = str(tenant_id)
        today = time.strftime("%Y-%m-%d")
        try:
            await redis.hincrby(f"metrics:pin_blocked:{tid}:{today}", f"tbl_{table_id}:{client_ip}", 1)
        except Exception as e:
            logger.warning(f"[METRICS] Error recording PIN brute force metric: {e}")

    @staticmethod
    async def get_daily_metrics_summary(
        redis,
        tenant_id: uuid.UUID | str,
    ) -> Dict[str, Any]:
        """Fetch daily operational and security metrics."""
        if not redis:
            return {"status": "redis_unavailable"}

        tid = str(tenant_id)
        today = time.strftime("%Y-%m-%d")
        try:
            dispatches = await redis.hgetall(f"metrics:otp_dispatched:{tid}:{today}") or {}
            verified_count = await redis.get(f"metrics:otp_verified:{tid}:{today}") or "0"
            sms_count = await redis.get(f"metrics:sms_count:{tid}:{today}") or "0"
            sms_total = int(sms_count)
            estimated_spend = float(Decimal(sms_total) * SMS_COST_PER_MSG_INR)

            return {
                "date": today,
                "tenant_id": tid,
                "otp_dispatches": {k.decode("utf-8") if isinstance(k, bytes) else k: int(v) for k, v in dispatches.items()},
                "otp_verified_total": int(verified_count),
                "sms_count_total": sms_total,
                "daily_estimated_sms_spend_inr": estimated_spend,
                "budget_alert_tripped": estimated_spend > float(DAILY_SMS_BUDGET_INR),
            }
        except Exception as e:
            logger.warning(f"[METRICS] Error fetching metrics summary: {e}")
            return {"error": str(e)}
