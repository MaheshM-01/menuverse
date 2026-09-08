"""
Unit tests for KOT Phase 7: Analytics Service, Station Throughput, and ML Ground Truth MAE.
"""

import uuid
import pytest
from unittest.mock import AsyncMock, MagicMock

from app.services.kot_analytics_service import KOTAnalyticsService


@pytest.mark.asyncio
async def test_station_throughput_calculation():
    """Verify calculation of completed tickets and average prep seconds."""
    service = KOTAnalyticsService()
    tenant_id = uuid.uuid4()

    mock_db = AsyncMock()
    # Mock raw query fail to test fallback query
    mock_db.execute.side_effect = [
        Exception("View not found in test environment"),  # MatView query
        MagicMock(fetchall=MagicMock(return_value=[
            ("Hot Kitchen", 600, 600),
            ("Hot Kitchen", 720, 600),
            ("Tandoor", 480, 500),
        ])),
    ]

    stats = await service.get_station_throughput(mock_db, tenant_id)

    assert len(stats) == 2
    hot_kitchen = next((s for s in stats if s["station_name"] == "Hot Kitchen"), None)
    assert hot_kitchen is not None
    assert hot_kitchen["tickets_completed"] == 2
    assert hot_kitchen["avg_prep_seconds"] == 660.0


@pytest.mark.asyncio
async def test_ml_ground_truth_mae_calculation():
    """Verify calculation of MAE and flagging for fast/slow chef taps."""
    service = KOTAnalyticsService()
    tenant_id = uuid.uuid4()

    mock_db = AsyncMock()
    # Mock fallback records: (actual_seconds, predicted_seconds)
    mock_db.execute.side_effect = [
        Exception("View not found"),
        MagicMock(fetchall=MagicMock(return_value=[
            (20, 600),     # < 30s -> Flagged too fast! (error: 580)
            (620, 600),    # Normal (error: 20)
            (2000, 600),   # > 3x predicted -> Flagged slow! (error: 1400)
        ])),
    ]

    quality = await service.get_ml_ground_truth_quality(mock_db, tenant_id)

    assert quality["total_tickets"] == 3
    assert quality["flagged_too_fast"] == 1
    assert quality["flagged_too_slow"] == 1
    # MAE = (580 + 20 + 1400) / 3 = 666.7
    assert quality["mae_seconds"] == pytest.approx(666.7, rel=1e-2)
