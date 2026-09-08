"""
Failed Email Receipt Retry Worker — Redis DLQ Consumer.

Pulls failed email receipt payloads from Redis list ('failed_receipt_emails')
and retries SendGrid delivery up to max 3 attempts.

Supports both:
  1. APScheduler (AsyncIO in-process scheduler)
  2. Celery Beat schedule (every 300 seconds / 5 minutes)
"""

import asyncio
import json
import logging
from typing import Any

from app.core.dependencies import get_redis
from app.services.digital_receipt_service import digital_receipt_service

logger = logging.getLogger(__name__)


async def process_failed_receipt_emails(redis_client: Any = None) -> dict[str, int]:
    """
    Worker task: Processes queued failed receipt emails from Redis.
    Runs every 5 minutes (300 seconds).
    """
    if redis_client is None:
        redis_client = await get_redis()

    if not redis_client:
        logger.warning("Redis unavailable; skipping receipt retry worker run")
        return {"processed": 0, "failed": 0}

    try:
        queue_len = await redis_client.llen("failed_receipt_emails")
    except Exception as e:
        logger.error(f"Error checking failed_receipt_emails queue length: {e}")
        return {"processed": 0, "failed": 0}

    if queue_len == 0:
        return {"processed": 0, "failed": 0}

    logger.info(f"Processing {queue_len} failed receipt emails from Redis DLQ...")
    processed_count = 0
    failed_count = 0

    # Drain queue batch
    for _ in range(queue_len):
        raw_data = await redis_client.rpop("failed_receipt_emails")
        if not raw_data:
            break

        try:
            payload = json.loads(raw_data if isinstance(raw_data, str) else raw_data.decode("utf-8"))
            invoice_id = payload.get("invoice_id")
            customer_email = payload.get("email")
            attempts = payload.get("attempts", 1)

            if not invoice_id or not customer_email:
                continue

            result = await digital_receipt_service.send_email_receipt(invoice_id, customer_email)
            if result.get("status") == "SENT":
                processed_count += 1
                logger.info(f"Successfully retried email receipt for invoice {invoice_id}")
            else:
                failed_count += 1
                if attempts < 3:
                    payload["attempts"] = attempts + 1
                    await redis_client.lpush("failed_receipt_emails", json.dumps(payload))
                    logger.warning(f"Receipt email for invoice {invoice_id} failed attempt {attempts}, requeued")
                else:
                    logger.error(f"Receipt email for invoice {invoice_id} exceeded max retries (3), dropped")

        except Exception as e:
            logger.error(f"Exception processing failed receipt item: {e}")
            failed_count += 1

    return {"processed": processed_count, "failed": failed_count}


# Celery Beat Schedule Configuration Export (Every 5 minutes = 300s)
CELERY_BEAT_SCHEDULE = {
    "retry-failed-receipts": {
        "task": "app.workers.receipt_retry.process_failed_receipt_emails",
        "schedule": 300.0,  # Every 5 minutes
    },
}
