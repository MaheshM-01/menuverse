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
        clean_select = select(Table).where(Table.status == "CLEANING", Table.cleaning_until <= now_utc)
        res_clean_tables = (await db.execute(clean_select)).scalars().all()
        cleaned_ids = []
        import secrets
        for tbl in res_clean_tables:
            tbl.status = "EMPTY"
            tbl.is_occupied = False
            tbl.cleaning_until = None
            tbl.current_customer_id = None
            tbl.current_pin = f"{secrets.randbelow(9000) + 1000}"
            tbl.pin_updated_at = now_utc
            cleaned_ids.append(tbl.id)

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
                            import secrets
                            table.status = "EMPTY"
                            table.is_occupied = False
                            table.cleaning_until = None
                            table.current_customer_id = None
                            table.current_pin = f"{secrets.randbelow(9000) + 1000}"
                            table.pin_updated_at = now_utc
                            await db.commit()
                            logger.info(f"[TURNOVER] Table {table_id} 5-minute cleaning expired -> Reset to EMPTY with fresh PIN")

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
        Rotates PIN and updates pin_updated_at so stale tokens are immediately invalidated.
        """
        import secrets
        new_pin = f"{secrets.randbelow(9000) + 1000}"
        now_utc = datetime.now(timezone.utc)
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
                current_pin=new_pin,
                pin_updated_at=now_utc,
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
            if table.tenant_id:
                await redis.publish(
                    f"ws:floor:{table.tenant_id}",
                    json.dumps({
                        "event": "table_pin_rotated",
                        "table_id": table.id,
                        "new_pin": table.current_pin,
                        "rotated_by": "staff_cleaned",
                    }),
                )
        except Exception as e:
            logger.warning(f"Failed to broadcast table cleaned: {e}")

        return table


table_turnover_service = TableTurnoverService()
