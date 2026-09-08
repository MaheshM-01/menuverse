"""
Settlement Scheduler Worker — Timezone-Aware Day-End Settlement.

Runs periodically (every 15 minutes) to check if any active restaurant tenant
has reached the end of their business day (between 23:45 and 23:59 local time).
Uses Redis distributed lock to ensure single execution per tenant per day.
"""

import logging
from datetime import datetime
import pytz
from sqlalchemy import select

from app.core.dependencies import get_redis
from app.db.session import async_session_factory
from app.db.models import Tenant
from app.services.payment_service import generate_day_end_settlement

logger = logging.getLogger(__name__)


async def check_and_run_settlements():
    """
    Every 15 minutes, checks each active tenant's local time.
    If between 23:45 and 23:59 local time, acquires a Redis lock for the day and runs settlement.
    """
    logger.info("Running settlement scheduler check...")
    async with async_session_factory() as db:
        result = await db.execute(select(Tenant).where(Tenant.is_active == True))
        tenants = list(result.scalars().all())

        redis_client = await get_redis()

        for tenant in tenants:
            try:
                tz = pytz.timezone(tenant.timezone or "Asia/Kolkata")
                now_local = datetime.now(tz)

                # Trigger if local time is between 23:45 and 23:59
                if now_local.hour == 23 and now_local.minute >= 45:
                    date_str = now_local.strftime("%Y-%m-%d")
                    lock_key = f"settlement_lock:{tenant.id}:{date_str}"

                    acquired = False
                    if redis_client:
                        acquired = await redis_client.set(lock_key, "LOCKED", nx=True, ex=3600 * 2)
                    else:
                        acquired = True

                    if acquired:
                        logger.info(f"Triggering day-end settlement for tenant {tenant.name} ({date_str} {tenant.timezone})")
                        await generate_day_end_settlement(db, tenant, settlement_date=now_local)
            except Exception as e:
                logger.error(f"Error checking settlement for tenant {tenant.id}: {e}")
