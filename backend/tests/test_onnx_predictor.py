"""
Tests for KOTPrepTimePredictor and 3-Stage ML Lifecycle.
"""

import pytest
import numpy as np
from datetime import datetime
from app.ml.onnx_predictor import KOTPrepTimePredictor, kot_ml_predictor, FEATURE_NAMES


def test_feature_extraction_length_and_types():
    predictor = KOTPrepTimePredictor(stage=1)
    feats = predictor.extract_features(
        dish_id="dish-123",
        category="tandoor",
        base_prep_time=15.0,
        quantity=3,
        customizations=["Extra Butter", "Crispy"],
        station_queue_depth=4,
        station_items_in_progress=2,
        kitchen_active_orders=7,
        source="swiggy",
        active_chefs=4,
        rolling_delay_ratio=1.1,
    )

    assert isinstance(feats, np.ndarray)
    assert feats.shape == (14,)
    assert len(FEATURE_NAMES) == 14
    # Category tandoor should be mapped to 1
    assert feats[1] == 1.0
    # Base prep time
    assert feats[2] == 15.0
    # Quantity
    assert feats[3] == 3.0
    # Customizations count
    assert feats[4] == 2.0


def test_stage_1_rules_heuristic():
    predictor = KOTPrepTimePredictor(stage=1)
    res = predictor.predict(
        dish_id="dish-grill-1",
        category="grill",
        base_prep_time=10.0,
        quantity=1,
        station_queue_depth=0,
    )

    assert res["stage"] == 1
    assert res["engine"] == "stage_1_rules_heuristic"
    assert res["predicted_prep_minutes"] >= 3.0
    assert res["latency_ms"] < 10.0  # Fast execution < 10ms


def test_stage_2_shadow_mode():
    predictor = KOTPrepTimePredictor(stage=2)
    res = predictor.predict(
        dish_id="dish-curry-1",
        category="curry",
        base_prep_time=14.0,
        quantity=2,
        station_queue_depth=5,
    )

    assert res["stage"] == 2
    assert res["engine"] == "stage_2_shadow_mode"
    # In shadow mode, returned time is heuristic to avoid kitchen disruption
    assert res["predicted_prep_minutes"] == res["heuristic_prep_minutes"]
    assert "ml_prep_minutes" in res
    assert "diff_minutes" in res
    assert isinstance(res["is_drift"], bool)

    status = predictor.get_status()
    assert status["total_predictions"] >= 1
    assert status["stage"] == 2


def test_stage_3_graceful_fallback():
    predictor = KOTPrepTimePredictor(stage=3)
    res = predictor.predict(
        dish_id="dish-dessert-1",
        category="dessert",
        base_prep_time=8.0,
        quantity=1,
    )

    assert res["stage"] == 3
    # Either onnx runtime or calibrated fallback
    assert "stage_3" in res["engine"]
    assert res["predicted_prep_minutes"] > 0
    assert res["latency_ms"] < 15.0


def test_drift_detection():
    predictor = KOTPrepTimePredictor(stage=2)
    # Trigger with high queue depth
    res = predictor.predict(
        dish_id="dish-biryani-1",
        category="tandoor",
        base_prep_time=25.0,
        quantity=5,
        station_queue_depth=12,
        rolling_delay_ratio=2.0,
    )

    assert "is_drift" in res
    assert predictor.get_status()["total_predictions"] >= 1
