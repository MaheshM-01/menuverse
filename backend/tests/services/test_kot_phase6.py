"""
Unit tests for KOT Phase 6: Smart Alert Engine, Delay Breaches, and Table Turn Sessions.
"""

import time
import uuid
import pytest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock

from app.services.alert_engine import SmartAlertEngine, AlertPriority, AlertType
from app.services.table_turn_service import TableTurnService
from app.db.kot_models import KOTTicket, KitchenStation, TableSession


@pytest.mark.asyncio
async def test_prep_time_exceeded_p0_alert():
    """Verify that orders exceeding predicted ETA by >5m trigger P0 alerts."""
    engine = SmartAlertEngine()
    tenant_id = uuid.uuid4()
    now = datetime.now(timezone.utc)

    # Ticket started 20 minutes ago, predicted was 10 minutes (overdue by 10m > 5m threshold)
    started_time = datetime.fromtimestamp(now.timestamp() - 1200, tz=timezone.utc)

    mock_ticket = KOTTicket(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        station_id=uuid.uuid4(),
        ticket_number=42,
        status="IN_PROGRESS",
        predicted_prep_seconds=600,
        started_at=started_time,
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [mock_ticket]
    mock_db.execute.return_value = mock_res

    alerts = await engine.check_ticket_alerts(mock_db, tenant_id)

    assert len(alerts) >= 1
    p0_alerts = [a for a in alerts if a["priority"] == AlertPriority.P0]
    assert len(p0_alerts) >= 1
    assert p0_alerts[0]["type"] == AlertType.PREP_TIME_EXCEEDED
    assert "Ticket #42" in p0_alerts[0]["title"]


@pytest.mark.asyncio
async def test_station_queue_overload_p1_alert():
    """Verify that queue depth >= 80% capacity triggers P1 alert."""
    engine = SmartAlertEngine()
    tenant_id = uuid.uuid4()

    station = KitchenStation(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Tandoor",
        capacity=5,
    )

    # 4 tickets active on capacity 5 (80%)
    alert = await engine.check_station_queue_overload(
        db=AsyncMock(),
        tenant_id=tenant_id,
        station=station,
        current_queue_depth=4,
    )

    assert alert is not None
    assert alert["priority"] == AlertPriority.P1
    assert alert["type"] == AlertType.STATION_QUEUE_OVERLOAD
    assert "Tandoor" in alert["title"]


@pytest.mark.asyncio
async def test_table_turn_seated_delay_alert():
    """Verify table seated > 15m without order triggers P2 alert."""
    engine = SmartAlertEngine()
    tenant_id = uuid.uuid4()
    now = datetime.now(timezone.utc)

    # Seated 20 minutes ago with no first order
    seated_time = datetime.fromtimestamp(now.timestamp() - 1200, tz=timezone.utc)

    session = TableSession(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        table_id=14,
        seated_at=seated_time,
        first_order_at=None,
        paid_at=None,
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [session]
    mock_db.execute.return_value = mock_res

    alerts = await engine.check_table_turn_alerts(mock_db, tenant_id)

    assert len(alerts) >= 1
    table_alerts = [a for a in alerts if a["type"] == AlertType.TABLE_NO_ORDER]
    assert len(table_alerts) == 1
    assert "Table 14" in table_alerts[0]["title"]


@pytest.mark.asyncio
async def test_close_table_session_computes_turn_time():
    """Verify closing a session records turn time in minutes."""
    service = TableTurnService()
    now = datetime.now(timezone.utc)
    seated_time = datetime.fromtimestamp(now.timestamp() - 3600, tz=timezone.utc)  # 60 mins ago

    session = TableSession(
        id=uuid.uuid4(),
        tenant_id=uuid.uuid4(),
        table_id=5,
        seated_at=seated_time,
        paid_at=None,
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = session
    mock_db.execute.return_value = mock_res

    closed = await service.close_session(mock_db, session.id)

    assert closed is not None
    assert closed.total_turn_minutes >= 59
    assert closed.paid_at is not None
