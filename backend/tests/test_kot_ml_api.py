"""
Tests for KOT ML Endpoints (/api/v1/kot/ml/predict & /api/v1/kot/ml/status).
"""

import pytest
from httpx import AsyncClient, ASGITransport
from main import app


@pytest.mark.asyncio
async def test_kot_ml_predict_endpoint():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        payload = {
            "dish_id": "dish-test-42",
            "category": "grill",
            "base_prep_time": 15.0,
            "quantity": 2,
            "customizations": ["Well Done", "No Salt"],
            "station_queue_depth": 3,
            "station_items_in_progress": 1,
            "kitchen_active_orders": 4,
            "source": "dine_in",
            "active_chefs": 3,
            "rolling_delay_ratio": 1.0,
        }
        res = await ac.post("/api/v1/kot/ml/predict", json=payload)
        assert res.status_code == 200
        data = res.json()
        assert data["dish_id"] == "dish-test-42"
        assert data["predicted_prep_minutes"] > 0
        assert "stage" in data
        assert "engine" in data
        assert "features" in data
        assert len(data["features"]) == 14


@pytest.mark.asyncio
async def test_kot_ml_status_endpoint():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/v1/kot/ml/status")
        assert res.status_code == 200
        data = res.json()
        assert data["stage"] in [1, 2, 3]
        assert data["features_count"] == 14
        assert "drift_rate_pct" in data
