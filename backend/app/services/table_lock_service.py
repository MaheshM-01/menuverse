"""
Table Lock Service — BookMyShow-Style Real-Time Table Reservation & Seat Locking.
Prevents race conditions / double bookings across multiple guests.
Features non-blocking atomic optimistic lock leases with 5-minute TTL,
live countdowns, and automated reconciliation. Zero long-lived DB transactions.
"""

import json
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis_client import get_redis_client
from app.db.models import Table

logger = logging.getLogger(__name__)


class TableLockService:
    """
    Manages BookMyShow-style temporary table hold and distributed reservation locks.
    Employs single-statement atomic UPDATE leases (optimistic concurrency)
    to eliminate long-lived row-locks and connection pool exhaustion.
    """

    @staticmethod
    async def lock_table(
        db: AsyncSession,
        table_id: int,
        session_id: str,
        customer_name: str = "Guest",
        duration_seconds: int = 300,
    ) -> dict:
        """
        Acquires an atomic optimistic lease on a table (BookMyShow-style 5-min hold).
        Executes an instant atomic UPDATE ... WHERE condition.
        Transaction duration: ~1-3 milliseconds (never held for 5 minutes).
        """
        now_utc = datetime.now(timezone.utc)
        locked_until = now_utc + timedelta(seconds=duration_seconds)

        # Atomic lock lease condition:
        # 1. Table is currently EMPTY
        # 2. Table was LOCKED but the lease has already expired
        # 3. Table is already held by the SAME session (lease refresh/extension)
        lock_condition = and_(
            Table.id == table_id,
            or_(
                Table.status == "EMPTY",
                and_(Table.status == "LOCKED", or_(Table.locked_until == None, Table.locked_until <= now_utc)),
                and_(Table.status == "LOCKED", Table.locked_by_session == session_id),
            ),
        )

        update_stmt = (
            update(Table)
            .where(lock_condition)
            .values(
                status="LOCKED",
                locked_until=locked_until,
                locked_by_session=session_id,
                is_occupied=True,
            )
            .returning(Table)
        )

        res = await db.execute(update_stmt)
        table = res.scalar_one_or_none()

        if table:
            # Atomic lock successfully acquired in a single statement!
            await db.commit()
            await db.refresh(table)

            try:
                redis = await get_redis_client()
                await redis.publish(
                    "ws:admin/crowd",
                    json.dumps({
                        "event": "table_locked",
                        "table_id": table_id,
                        "status": "LOCKED",
                        "locked_by": session_id,
                        "locked_until": locked_until.isoformat(),
                        "duration_seconds": duration_seconds,
                        "customer_name": customer_name,
                    }),
                )
            except Exception as e:
                logger.warning(f"Failed to broadcast table_locked: {e}")

            logger.info(f"[LOCK] Table {table_id} atomically locked by session {session_id} until {locked_until.isoformat()}")

            return {
                "success": True,
                "table_id": table_id,
                "status": "LOCKED",
                "locked_until": locked_until.isoformat(),
                "duration_seconds": duration_seconds,
                "session_id": session_id,
            }

        # If atomic update did not match, inspect current state without locks
        stmt = select(Table).where(Table.id == table_id)
        res = await db.execute(stmt)
        existing = res.scalar_one_or_none()
        if not existing:
            raise ValueError("Table not found")

        if existing.status == "LOCKED" and existing.locked_until and existing.locked_until > now_utc:
            remaining_secs = max(0, int((existing.locked_until - now_utc).total_seconds()))
            return {
                "success": False,
                "error": "TABLE_HELD_BY_ANOTHER_GUEST",
                "message": f"Table is currently held by another customer. Remaining hold: {remaining_secs}s.",
                "remaining_seconds": remaining_secs,
                "table_id": table_id,
            }

        if existing.status == "CLEANING":
            remaining_secs = 300
            if existing.cleaning_until and existing.cleaning_until > now_utc:
                remaining_secs = max(0, int((existing.cleaning_until - now_utc).total_seconds()))
            return {
                "success": False,
                "error": "TABLE_BEING_SANITIZED",
                "message": f"Table is currently being sanitized for safety. Please wait {remaining_secs}s.",
                "remaining_seconds": remaining_secs,
                "table_id": table_id,
            }

        if existing.status in ("OCCUPIED_BROWSING", "FOOD_COOKING", "FOOD_SERVED"):
            logger.info(f"[LOCK] Companion guest {customer_name} (session {session_id}) joined active table {table_id} (status: {existing.status})")
            return {
                "success": True,
                "table_id": table_id,
                "status": existing.status,
                "locked_until": None,
                "duration_seconds": duration_seconds,
                "session_id": session_id,
                "is_companion": True,
                "message": f"Joined active party at Table {table_id}!",
            }

        return {
            "success": False,
            "error": "TABLE_OCCUPIED",
            "message": f"Table is currently {existing.status}. Please select another table.",
            "table_id": table_id,
        }

    @staticmethod
    async def unlock_table(
        db: AsyncSession,
        table_id: int,
        session_id: str | None = None,
        force: bool = False,
    ) -> dict:
        """
        Releases a table lock using an atomic single-statement update.
        """
        unlock_condition = Table.id == table_id
        if not force and session_id:
            unlock_condition = and_(
                Table.id == table_id,
                Table.status == "LOCKED",
                Table.locked_by_session == session_id,
            )

        update_stmt = (
            update(Table)
            .where(unlock_condition)
            .values(
                status="EMPTY",
                locked_until=None,
                locked_by_session=None,
                is_occupied=False,
            )
            .returning(Table)
        )

        res = await db.execute(update_stmt)
        table = res.scalar_one_or_none()

        if table:
            await db.commit()
            try:
                redis = await get_redis_client()
                await redis.publish(
                    "ws:admin/crowd",
                    json.dumps({
                        "event": "table_status",
                        "table_id": table_id,
                        "status": "EMPTY",
                        "reason": "lock_released",
                    }),
                )
            except Exception as e:
                logger.warning(f"Failed to broadcast table_unlocked: {e}")

            logger.info(f"[LOCK] Table {table_id} atomically unlocked back to EMPTY")
            return {"success": True, "table_id": table_id, "status": "EMPTY"}

        return {"success": False, "error": "UNAUTHORIZED_UNLOCK", "message": "Cannot unlock table"}

    @staticmethod
    async def release_expired_locks(db: AsyncSession) -> int:
        """
        Reaper task: Checks for expired table locks and returns them to EMPTY.
        """
        now_utc = datetime.now(timezone.utc)
        stmt = (
            update(Table)
            .where(Table.status == "LOCKED", Table.locked_until <= now_utc)
            .values(
                status="EMPTY",
                locked_until=None,
                locked_by_session=None,
                is_occupied=False,
            )
            .returning(Table.id)
        )
        res = await db.execute(stmt)
        expired_ids = res.scalars().all()

        if expired_ids:
            await db.commit()
            try:
                redis = await get_redis_client()
                for tid in expired_ids:
                    await redis.publish(
                        "ws:admin/crowd",
                        json.dumps({
                            "event": "table_status",
                            "table_id": tid,
                            "status": "EMPTY",
                            "reason": "lock_expired",
                        }),
                    )
            except Exception:
                pass

        return len(expired_ids)


table_lock_service = TableLockService()
