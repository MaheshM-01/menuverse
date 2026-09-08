"""
Unit tests for KOT Engine & Station Router.
Validates ticket lifecycle, debouncing, and ground truth validation.
"""

import uuid
import pytest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

from app.db.kot_models import KitchenStation, KOTTicket, OrderAuditLog
from app.services.kds_service import StationRouter, get_station_for_category
from app.services.kot_engine import KOTEngine, DebounceError, KOTEngineError


def test_get_station_for_category():
    """Verify legacy category fallback mappings."""
    assert get_station_for_category("Starters") == "hot_kitchen"
    assert get_station_for_category("Tandoori Chicken") == "tandoor"
    assert get_station_for_category("Mocktails") == "bar"
    assert get_station_for_category("Ice Cream") == "dessert"
    assert get_station_for_category("Green Salad") == "salad"
    assert get_station_for_category("Unknown Exotic Dish") == "hot_kitchen"


@pytest.mark.asyncio
async def test_station_router_single_capable():
    """Verify routing when only one station is capable."""
    router = StationRouter()
    tenant_id = uuid.uuid4()
    station_id = uuid.uuid4()

    mock_station = KitchenStation(
        id=station_id,
        tenant_id=tenant_id,
        name="Tandoor",
        station_type="tandoor",
        categories=["Tandoor", "Kebab"],
        is_active=True,
        display_order=1,
    )

    mock_dish = MagicMock()
    mock_dish.category.name = "Tandoor"

    with patch.object(router, "get_capable_stations", new=AsyncMock(return_value=[mock_station])):
        result = await router.route_item(None, mock_dish, tenant_id)
        assert result == station_id


@pytest.mark.asyncio
async def test_kot_engine_start_item_debounce():
    """Verify that debouncing rejects rapid taps within 500ms."""
    engine = KOTEngine()
    chef_id = uuid.uuid4()
    ticket_id = uuid.uuid4()

    mock_redis = AsyncMock()
    mock_redis.get = AsyncMock(return_value="1")  # Debounce key exists

    with pytest.raises(DebounceError, match="500ms"):
        await engine.start_item(
            db=MagicMock(),
            ticket_id=ticket_id,
            item_index=0,
            chef_id=chef_id,
            redis_client=mock_redis,
        )


@pytest.mark.asyncio
async def test_kot_engine_complete_item_ground_truth_fast():
    """Verify ground truth validation flags taps under 30 seconds."""
    engine = KOTEngine()
    ticket_id = uuid.uuid4()
    tenant_id = uuid.uuid4()
    order_id = uuid.uuid4()

    now = datetime.now(timezone.utc)
    # Item started 10 seconds ago
    started_time = datetime.fromtimestamp(now.timestamp() - 10, tz=timezone.utc)

    ticket = KOTTicket(
        id=ticket_id,
        tenant_id=tenant_id,
        order_id=order_id,
        station_id=uuid.uuid4(),
        status="IN_PROGRESS",
        predicted_prep_seconds=300,
        items_json=[
            {
                "dish_id": str(uuid.uuid4()),
                "name": "Paneer Tikka",
                "qty": 1,
                "status": "IN_PROGRESS",
                "started_at": started_time.isoformat(),
            }
        ],
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = ticket
    mock_db.execute.return_value = mock_res

    res = await engine.complete_item(
        db=mock_db,
        ticket_id=ticket_id,
        item_index=0,
        chef_id=uuid.uuid4(),
        redis_client=None,
    )

    assert res["ground_truth_flag"] == "FLAGGED_TOO_FAST"
    assert ticket.status == "READY"
