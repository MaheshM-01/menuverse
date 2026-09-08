"""
Table Turn Service - Neuralz 4D MenuKit Kitchen & Dining Optimization.
Tracks table turnaround metrics, course-by-course delays, and revenue velocity.
"""

import uuid
from datetime import datetime, timezone
from typing import Any
from sqlalchemy import select, and_, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.kot_models import TableSession


class TableTurnService:
    """
    Computes table session durations and dining turn analytics.
    """

    async def get_active_sessions(
        self, db: AsyncSession, tenant_id: uuid.UUID
    ) -> list[TableSession]:
        """Fetch all currently occupied tables."""
        stmt = (
            select(TableSession)
            .where(
                and_(TableSession.tenant_id == tenant_id, TableSession.paid_at.is_(None))
            )
            .order_by(TableSession.seated_at.desc())
        )
        res = await db.execute(stmt)
        return list(res.scalars().all())

    async def close_session(
        self, db: AsyncSession, session_id: uuid.UUID
    ) -> TableSession | None:
        """Mark table session completed upon payment confirmation."""
        stmt = select(TableSession).where(TableSession.id == session_id)
        res = await db.execute(stmt)
        session = res.scalar_one_or_none()
        if not session:
            return None

        now = datetime.now(timezone.utc)
        session.paid_at = now
        total_mins = int((now - session.seated_at).total_seconds() / 60)
        session.total_turn_minutes = total_mins
        await db.commit()
        await db.refresh(session)
        return session

    async def get_daily_turn_stats(
        self, db: AsyncSession, tenant_id: uuid.UUID
    ) -> dict[str, Any]:
        """Calculate average and median turn times for today."""
        stmt = select(
            func.avg(TableSession.total_turn_minutes),
            func.count(TableSession.id),
            func.min(TableSession.total_turn_minutes),
            func.max(TableSession.total_turn_minutes),
        ).where(
            and_(
                TableSession.tenant_id == tenant_id,
                TableSession.paid_at.is_not(None),
            )
        )
        res = await db.execute(stmt)
        avg_turn, count, min_turn, max_turn = res.first() or (0, 0, 0, 0)

        return {
            "avg_turn_minutes": round(float(avg_turn or 0), 1),
            "completed_turns": count or 0,
            "fastest_turn_min": min_turn or 0,
            "longest_turn_min": max_turn or 0,
        }


table_turn_service = TableTurnService()
