"""
Session TTL Sweeper Worker (Audit Gap A1).

Runs as an asynchronous background task every 5 minutes.
Expires idle dining sessions (no activity for 45+ minutes) and
auto-clears tables whose cleaning period has elapsed.
"""

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from app.core.config import settings
from app.db.session import async_session_factory
from app.db.models import Customer, Table

logger = logging.getLogger("ttl_sweeper")


async def sweep_expired_sessions() -> int:
    """Find and expire sessions with >45 minutes of inactivity."""
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(minutes=settings.SESSION_TTL_MINUTES)
    expired_count = 0

    async with async_session_factory() as db:
        try:
            # 1. Fetch expired active/unpaid sessions
            stmt = (
                select(Customer)
                .where(
                    Customer.status.in_(["ACTIVE", "BILL_REQUESTED"]),
                    Customer.last_activity_at < cutoff,
                    Customer.is_active == True,
                )
            )
            res = await db.execute(stmt)
            expired_customers = res.scalars().all()

            affected_tables = set()
            for cust in expired_customers:
                cust.status = "EXPIRED"
                expired_count += 1
                if cust.table_id:
                    affected_tables.add(cust.table_id)

            # 2. Auto-clear tables where cleaning timer expired
            clean_stmt = (
                select(Table)
                .where(
                    Table.status == "CLEANING",
                    Table.cleaning_until < now,
                )
            )
            clean_res = await db.execute(clean_stmt)
            cleaned_tables = clean_res.scalars().all()
            for tbl in cleaned_tables:
                tbl.status = "EMPTY"
                tbl.is_occupied = False
                tbl.current_customer_id = None
                tbl.cleaning_until = None
                logger.info(f"[Sweeper] Table #{tbl.id} cleaning timer expired -> marked EMPTY")

            # 3. Recompute table status for tables affected by expired sessions
            for tbl_id in affected_tables:
                active_stmt = (
                    select(Customer)
                    .where(
                        Customer.table_id == tbl_id,
                        Customer.status.in_(["ACTIVE", "BILL_REQUESTED"]),
                        Customer.is_active == True,
                    )
                )
                active_res = await db.execute(active_stmt)
                remaining_active = active_res.scalars().all()
                if not remaining_active:
                    tbl_res = await db.execute(select(Table).where(Table.id == tbl_id))
                    table_obj = tbl_res.scalar_one_or_none()
                    if table_obj and table_obj.status not in ("CLEANING", "EMPTY"):
                        table_obj.status = "EMPTY"
                        table_obj.is_occupied = False
                        table_obj.current_customer_id = None
                        logger.info(f"[Sweeper] Table #{tbl_id} has 0 active sessions -> marked EMPTY")

            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.error(f"[Sweeper Error] Error during session TTL sweep: {e}")

    return expired_count


async def run_session_ttl_sweeper():
    """Continuous background loop running every 5 minutes."""
    logger.info("[Sweeper] Starting Session TTL background worker (interval: 300s)...")
    while True:
        try:
            await asyncio.sleep(300)
            expired = await sweep_expired_sessions()
            if expired > 0:
                logger.info(f"[Sweeper] Successfully expired {expired} idle dining sessions.")
        except asyncio.CancelledError:
            logger.info("[Sweeper] Session TTL worker task cancelled. Shutting down cleanly.")
            break
        except Exception as e:
            logger.error(f"[Sweeper Loop Error] {e}")
            await asyncio.sleep(10)
