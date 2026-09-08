"""
Smart Alert Engine - Kitchen Operations & Dining SLA Monitoring.
Evaluates ticket delays, queue overloads, printer failures, and table turn anomalies.
Classifies alerts into P0 (Critical), P1 (Warning), and P2 (Information).
"""

import time
import uuid
from datetime import datetime, timezone
from typing import Any
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.kot_models import KOTTicket, KitchenStation, TableSession
from app.db.models import Order, Dish
from app.api.websockets import ws_manager
from app.core.redis_client import get_redis_client


class AlertPriority:
    P0 = "P0"  # Critical: Immediate kitchen/waiter action
    P1 = "P1"  # Warning: Approaching SLA breach
    P2 = "P2"  # Info: Operational milestone


class AlertType:
    PREP_TIME_EXCEEDED = "PREP_TIME_EXCEEDED"
    AGGREGATOR_TIMEOUT = "AGGREGATOR_TIMEOUT"
    STATION_QUEUE_OVERLOAD = "STATION_QUEUE_OVERLOAD"
    ORDER_READY_NOT_SERVED = "ORDER_READY_NOT_SERVED"
    PRINTER_OFFLINE = "PRINTER_OFFLINE"
    DISH_86_POPULAR = "DISH_86_POPULAR"
    ALL_ITEMS_READY = "ALL_ITEMS_READY"
    AUTO_BUMP_TRIGGERED = "AUTO_BUMP_TRIGGERED"
    TABLE_NO_ORDER = "TABLE_NO_ORDER"
    TABLE_CHECK_WAITING = "TABLE_CHECK_WAITING"


class SmartAlertEngine:
    """
    Evaluates kitchen and floor plan state to generate prioritized actionable alerts.
    """

    def __init__(self):
        # In-memory active alerts cache: alert_id -> alert_dict
        self._active_alerts: dict[str, dict[str, Any]] = {}

    def get_active_alerts(self, tenant_id: str | None = None) -> list[dict[str, Any]]:
        alerts = list(self._active_alerts.values())
        if tenant_id:
            alerts = [a for a in alerts if a.get("tenant_id") == str(tenant_id)]
        return sorted(alerts, key=lambda a: (0 if a["priority"] == "P0" else 1 if a["priority"] == "P1" else 2, -a["timestamp"]))

    def dismiss_alert(self, alert_id: str) -> bool:
        if alert_id in self._active_alerts:
            del self._active_alerts[alert_id]
            return True
        return False

    async def check_ticket_alerts(self, db: AsyncSession, tenant_id: uuid.UUID) -> list[dict[str, Any]]:
        """
        Check active tickets for SLA delay breaches and unserved food.
        """
        now = datetime.now(timezone.utc)
        stmt = select(KOTTicket).where(
            and_(
                KOTTicket.tenant_id == tenant_id,
                KOTTicket.status.in_(["PENDING", "IN_PROGRESS", "READY"]),
            )
        )
        res = await db.execute(stmt)
        tickets = list(res.scalars().all())

        new_alerts = []
        for t in tickets:
            # 1. P0: Prep time exceeded by > 5 minutes
            if t.status in ["PENDING", "IN_PROGRESS"] and t.started_at:
                elapsed_sec = (now - t.started_at).total_seconds()
                pred_sec = t.predicted_prep_seconds or 600
                if elapsed_sec > (pred_sec + 300):  # 5 min over predicted
                    alert_id = f"prep-delay-{t.id}"
                    alert = {
                        "id": alert_id,
                        "tenant_id": str(tenant_id),
                        "type": AlertType.PREP_TIME_EXCEEDED,
                        "priority": AlertPriority.P0,
                        "title": f"Ticket #{t.ticket_number} Overdue by {int((elapsed_sec - pred_sec) / 60)}m",
                        "message": f"Prep time for station ticket #{t.ticket_number} has exceeded predicted SLA by >5 minutes.",
                        "station_id": str(t.station_id),
                        "ticket_id": str(t.id),
                        "timestamp": time.time(),
                        "sound": "urgent_ping",
                    }
                    self._active_alerts[alert_id] = alert
                    new_alerts.append(alert)
                    await ws_manager.broadcast_room(
                        f"ws:kds:station:{t.station_id}",
                        {"type": "ALERT", "alert": alert},
                    )
                    await ws_manager.broadcast_room(
                        f"ws:kds:manager:{tenant_id}",
                        {"type": "ALERT", "alert": alert},
                    )

            # 2. P1: Order READY for > 3 minutes without being served/bumped
            if t.status == "READY" and t.completed_at:
                wait_sec = (now - t.completed_at).total_seconds()
                if wait_sec > 180:  # 3 minutes
                    alert_id = f"ready-unserved-{t.id}"
                    alert = {
                        "id": alert_id,
                        "tenant_id": str(tenant_id),
                        "type": AlertType.ORDER_READY_NOT_SERVED,
                        "priority": AlertPriority.P1,
                        "title": f"Order Ready & Waiting Plating ({int(wait_sec / 60)}m)",
                        "message": f"Ticket #{t.ticket_number} has been sitting ready at pass for >3 minutes.",
                        "station_id": str(t.station_id),
                        "ticket_id": str(t.id),
                        "timestamp": time.time(),
                        "sound": "warning_chime",
                    }
                    self._active_alerts[alert_id] = alert
                    new_alerts.append(alert)
                    await ws_manager.broadcast_room(
                        f"ws:waiter:{tenant_id}",
                        {"type": "ALERT", "alert": alert},
                    )

        return new_alerts

    async def check_station_queue_overload(
        self,
        db: AsyncSession,
        tenant_id: uuid.UUID,
        station: KitchenStation,
        current_queue_depth: int,
    ) -> dict[str, Any] | None:
        """P1 Alert when station active tickets exceed 80% capacity."""
        if station.capacity and current_queue_depth >= int(station.capacity * 0.8):
            alert_id = f"queue-overload-{station.id}"
            alert = {
                "id": alert_id,
                "tenant_id": str(tenant_id),
                "type": AlertType.STATION_QUEUE_OVERLOAD,
                "priority": AlertPriority.P1,
                "title": f"Station {station.name} Overloaded ({current_queue_depth}/{station.capacity})",
                "message": f"Active queue has reached {current_queue_depth} tickets. Consider rebalancing.",
                "station_id": str(station.id),
                "timestamp": time.time(),
                "sound": "warning_chime",
            }
            self._active_alerts[alert_id] = alert
            await ws_manager.broadcast_room(
                f"ws:kds:manager:{tenant_id}",
                {"type": "ALERT", "alert": alert},
            )
            return alert
        return None

    async def check_table_turn_alerts(self, db: AsyncSession, tenant_id: uuid.UUID) -> list[dict[str, Any]]:
        """P2 Alerts for dining delays (seated > 15m without order, check requested > 10m)."""
        now = datetime.now(timezone.utc)
        stmt = select(TableSession).where(
            and_(TableSession.tenant_id == tenant_id, TableSession.paid_at.is_(None))
        )
        res = await db.execute(stmt)
        sessions = list(res.scalars().all())

        new_alerts = []
        for s in sessions:
            seated_mins = (now - s.seated_at).total_seconds() / 60
            if not s.first_order_at and seated_mins > 15:
                alert_id = f"table-no-order-{s.id}"
                alert = {
                    "id": alert_id,
                    "tenant_id": str(tenant_id),
                    "type": AlertType.TABLE_NO_ORDER,
                    "priority": AlertPriority.P2,
                    "title": f"Table {s.table_id} Seated {int(seated_mins)}m (No Order)",
                    "message": "Guests seated for over 15 minutes without an initial order placed.",
                    "table_id": s.table_id,
                    "timestamp": time.time(),
                }
                self._active_alerts[alert_id] = alert
                new_alerts.append(alert)
                await ws_manager.broadcast_room(
                    f"ws:waiter:{tenant_id}",
                    {"type": "ALERT", "alert": alert},
                )

            if s.check_requested_at and not s.paid_at:
                check_mins = (now - s.check_requested_at).total_seconds() / 60
                if check_mins > 10:
                    alert_id = f"table-check-wait-{s.id}"
                    alert = {
                        "id": alert_id,
                        "tenant_id": str(tenant_id),
                        "type": AlertType.TABLE_CHECK_WAITING,
                        "priority": AlertPriority.P1,
                        "title": f"Table {s.table_id} Bill Payment Pending {int(check_mins)}m",
                        "message": "Check was requested over 10 minutes ago but payment has not completed.",
                        "table_id": s.table_id,
                        "timestamp": time.time(),
                    }
                    self._active_alerts[alert_id] = alert
                    new_alerts.append(alert)
                    await ws_manager.broadcast_room(
                        f"ws:waiter:{tenant_id}",
                        {"type": "ALERT", "alert": alert},
                    )

        return new_alerts


alert_engine = SmartAlertEngine()
