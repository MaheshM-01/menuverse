"""
Table Turnover Service — Neuralz 4D MenuKit Dining Automation.
Handles 5-minute automated cleaning turnover after billing/payment,
manual override by floor staff, and persistent database reconciliation.
"""

import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import async_session_factory
from app.core.redis_client import get_redis_client
from app.db.models import Table

logger = logging.getLogger(__name__)


class TableTurnoverService:
    """
    Manages post-payment table turnover with persistent DB timestamps.
    Eliminates reliance on transient in-memory timers via self-healing DB reconciliation.
    """

    @staticmethod
    async def reconcile_expired_turnovers(db: AsyncSession) -> int:
        """
        Self-healing persistent state reconciler.
        Runs atomically on PostgreSQL:
          1. Any table in CLEANING whose cleaning_until <= now_utc -> transitions to EMPTY.
          2. Any table in LOCKED whose locked_until <= now_utc -> transitions to EMPTY.
        Guarantees that server reboots or crashes never lose timer state.
        """
        now_utc = datetime.now(timezone.utc)

        # 1. Clean expired turnover tables
        clean_stmt = (
            update(Table)
            .where(Table.status == "CLEANING", Table.cleaning_until <= now_utc)
            .values(
                status="EMPTY",
                is_occupied=False,
                cleaning_until=None,
                current_customer_id=None,
            )
            .returning(Table.id)
        )
        res_clean = await db.execute(clean_stmt)
        cleaned_ids = res_clean.scalars().all()

        # 2. Clean expired hold/lock tables
        lock_stmt = (
            update(Table)
            .where(Table.status == "LOCKED", Table.locked_until <= now_utc)
            .values(
                status="EMPTY",
                is_occupied=False,
                locked_until=None,
                locked_by_session=None,
            )
            .returning(Table.id)
        )
        res_lock = await db.execute(lock_stmt)
        unlocked_ids = res_lock.scalars().all()

        total_reconciled = len(cleaned_ids) + len(unlocked_ids)
        if total_reconciled > 0:
            await db.commit()
            logger.info(f"[RECONCILIATION] Cleaned {len(cleaned_ids)} tables and unlocked {len(unlocked_ids)} tables to EMPTY")

            try:
                redis = await get_redis_client()
                for tid in cleaned_ids:
                    await redis.publish(
                        "ws:admin/crowd",
                        json.dumps({
                            "event": "table_status",
                            "table_id": tid,
                            "status": "EMPTY",
                            "reason": "auto_turnover_completed",
                        }),
                    )
                for tid in unlocked_ids:
                    await redis.publish(
                        "ws:admin/crowd",
                        json.dumps({
                            "event": "table_status",
                            "table_id": tid,
                            "status": "EMPTY",
                            "reason": "lock_expired",
                        }),
                    )
            except Exception as r_err:
                logger.warning(f"Failed to publish reconciliation event: {r_err}")

        return total_reconciled

    @staticmethod
    async def schedule_auto_clear(table_id: int, delay_seconds: int = 300):
        """
        Asynchronous worker for immediate auto-clear after delay_seconds.
        Even if this in-memory task is interrupted by a reboot,
        the persistent DB timestamp 'cleaning_until' is reconciled on the next query or tick.
        """
        async def _worker():
            try:
                await asyncio.sleep(delay_seconds)
                async with async_session_factory() as db:
                    stmt = select(Table).where(Table.id == table_id)
                    res = await db.execute(stmt)
                    table = res.scalar_one_or_none()
                    if table and table.status == "CLEANING":
                        now_utc = datetime.now(timezone.utc)
                        if not table.cleaning_until or table.cleaning_until <= now_utc:
                            table.status = "EMPTY"
                            table.is_occupied = False
                            table.cleaning_until = None
                            table.current_customer_id = None
                            await db.commit()
                            logger.info(f"[TURNOVER] Table {table_id} 5-minute cleaning expired -> Reset to EMPTY")

                            try:
                                redis = await get_redis_client()
                                await redis.publish(
                                    "ws:admin/crowd",
                                    json.dumps({
                                        "event": "table_status",
                                        "table_id": table_id,
                                        "status": "EMPTY",
                                        "reason": "auto_turnover_completed",
                                    }),
                                )
                            except Exception:
                                pass
            except Exception as e:
                logger.error(f"[TURNOVER] Error in auto-clear worker for table {table_id}: {e}")

        asyncio.create_task(_worker())

    @staticmethod
    async def mark_table_cleaned(db: AsyncSession, table_id: int) -> Table:
        """
        Manual staff override: Instantly marks a CLEANING or occupied table as EMPTY.
        """
        stmt = (
            update(Table)
            .where(Table.id == table_id)
            .values(
                status="EMPTY",
                is_occupied=False,
                cleaning_until=None,
                current_customer_id=None,
                locked_until=None,
                locked_by_session=None,
            )
            .returning(Table)
        )
        res = await db.execute(stmt)
        table = res.scalar_one_or_none()
        if not table:
            raise ValueError("Table not found")

        await db.commit()
        await db.refresh(table)

        try:
            redis = await get_redis_client()
            await redis.publish(
                "ws:admin/crowd",
                json.dumps({
                    "event": "table_status",
                    "table_id": table_id,
                    "status": "EMPTY",
                    "reason": "staff_cleaned",
                }),
            )
        except Exception as e:
            logger.warning(f"Failed to broadcast table cleaned: {e}")

        return table


table_turnover_service = TableTurnoverService()
