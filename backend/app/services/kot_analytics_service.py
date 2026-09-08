"""
KOT Analytics Service - Queries materialized views or executes fallback live queries
for station throughput, table turns, and ML ground truth accuracy.
"""

import uuid
from typing import Any
from sqlalchemy import select, and_, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.kot_models import KOTTicket, KitchenStation, TableSession


class KOTAnalyticsService:
    """Provides high-performance analytics aggregation for KOT operations."""

    async def get_station_throughput(
        self, db: AsyncSession, tenant_id: uuid.UUID
    ) -> list[dict[str, Any]]:
        """Fetch station throughput and average prep seconds."""
        # Try querying materialized view first, fallback to table query
        try:
            query = text(
                "SELECT station_name, tickets_completed, avg_prep_seconds, p95_prep_seconds, delayed_count "
                "FROM mv_station_throughput WHERE tenant_id = :tid"
            )
            res = await db.execute(query, {"tid": str(tenant_id)})
            rows = res.fetchall()
            if rows:
                return [
                    {
                        "station_name": r[0],
                        "tickets_completed": r[1],
                        "avg_prep_seconds": round(float(r[2] or 0), 1),
                        "p95_prep_seconds": round(float(r[3] or 0), 1),
                        "delayed_count": r[4],
                    }
                    for r in rows
                ]
        except Exception:
            pass

        # Fallback query from primary tables
        stmt = select(
            KitchenStation.name,
            KOTTicket.actual_prep_seconds,
            KOTTicket.predicted_prep_seconds,
        ).join(
            KitchenStation, KOTTicket.station_id == KitchenStation.id
        ).where(
            and_(
                KOTTicket.tenant_id == tenant_id,
                KOTTicket.status == "BUMPED",
                KOTTicket.actual_prep_seconds.is_not(None),
            )
        )
        res = await db.execute(stmt)
        data = res.fetchall()

        station_map: dict[str, list[int]] = {}
        for sname, actual, pred in data:
            station_map.setdefault(sname, []).append(actual)

        return [
            {
                "station_name": sname,
                "tickets_completed": len(times),
                "avg_prep_seconds": round(sum(times) / len(times), 1) if times else 0,
                "p95_prep_seconds": sorted(times)[int(len(times) * 0.95)] if times else 0,
                "delayed_count": 0,
            }
            for sname, times in station_map.items()
        ]

    async def get_ml_ground_truth_quality(
        self, db: AsyncSession, tenant_id: uuid.UUID
    ) -> dict[str, Any]:
        """Fetch ML prediction error (MAE) and data hygiene stats."""
        try:
            query = text(
                "SELECT total_tickets, with_ground_truth, flagged_too_fast, flagged_too_slow, mae_seconds "
                "FROM mv_ml_ground_truth WHERE tenant_id = :tid ORDER BY day DESC LIMIT 1"
            )
            res = await db.execute(query, {"tid": str(tenant_id)})
            row = res.fetchone()
            if row:
                return {
                    "total_tickets": row[0],
                    "with_ground_truth": row[1],
                    "flagged_too_fast": row[2],
                    "flagged_too_slow": row[3],
                    "mae_seconds": round(float(row[4] or 0), 1),
                }
        except Exception:
            pass

        # Fallback live query
        stmt = select(
            KOTTicket.actual_prep_seconds,
            KOTTicket.predicted_prep_seconds,
        ).where(
            and_(
                KOTTicket.tenant_id == tenant_id,
                KOTTicket.status == "BUMPED",
                KOTTicket.actual_prep_seconds.is_not(None),
                KOTTicket.predicted_prep_seconds.is_not(None),
            )
        )
        res = await db.execute(stmt)
        records = res.fetchall()

        total = len(records)
        flagged_fast = sum(1 for a, p in records if a < 30)
        flagged_slow = sum(1 for a, p in records if a > p * 3)
        errors = [abs(a - p) for a, p in records]
        mae = (sum(errors) / total) if total > 0 else 0.0

        return {
            "total_tickets": total,
            "with_ground_truth": total,
            "flagged_too_fast": flagged_fast,
            "flagged_too_slow": flagged_slow,
            "mae_seconds": round(mae, 1),
        }


kot_analytics_service = KOTAnalyticsService()
