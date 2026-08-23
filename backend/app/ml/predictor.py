"""
Wait-Time Predictor — wraps the trained Ridge Pipeline model.

The model expects these features (in order):
  [queue_active_orders, total_items_count, max_prep_time_min,
   items_x_prep, queue_x_items,
   hour_of_day, day_of_week, is_weekend, is_rush_hour]

This wrapper handles all feature engineering from raw inputs.
"""

import os
import logging
from datetime import datetime

import joblib
import pandas as pd

logger = logging.getLogger(__name__)

MODEL_PATH = os.path.join(os.path.dirname(__file__), "models", "wait_time_model.pkl")


class WaitTimePredictor:
    """In-memory ML predictor loaded once at FastAPI startup."""

    def __init__(self):
        self.model = None

    def load(self) -> None:
        """Load the trained pipeline from disk into RAM."""
        if not os.path.exists(MODEL_PATH):
            logger.warning("wait_time_model.pkl not found at %s — predictions will use fallback", MODEL_PATH)
            return
        self.model = joblib.load(MODEL_PATH)
        logger.info("Wait-time ML model loaded into RAM from %s", MODEL_PATH)

    def predict(
        self,
        queue_active_orders: int,
        total_items_count: int,
        max_prep_time_min: int,
        hour_of_day: int | None = None,
        day_of_week: int | None = None,
    ) -> int:
        """
        Predict wait time in minutes.

        Args:
            queue_active_orders: Current kitchen queue length (from Redis)
            total_items_count: Number of items in this order
            max_prep_time_min: Highest base_prep_time among ordered dishes
            hour_of_day: Current hour (0-23), auto-detected if None
            day_of_week: Current day (0=Mon, 6=Sun), auto-detected if None

        Returns:
            Predicted wait time in minutes (integer, minimum 3)
        """
        now = datetime.now()
        if hour_of_day is None:
            hour_of_day = now.hour
        if day_of_week is None:
            day_of_week = now.weekday()

        # Engineer derived features (must match training pipeline)
        items_x_prep = total_items_count * max_prep_time_min
        queue_x_items = queue_active_orders * total_items_count
        is_weekend = 1 if day_of_week >= 5 else 0
        is_rush_hour = 1 if hour_of_day in range(12, 15) or hour_of_day in range(19, 22) else 0

        if self.model is None:
            # Fallback heuristic if model file missing
            eta = max_prep_time_min + (queue_active_orders * 1.5) + (total_items_count * 0.8)
            return max(3, round(eta))

        # Build DataFrame matching training feature names
        features = pd.DataFrame([{
            "queue_active_orders": queue_active_orders,
            "total_items_count": total_items_count,
            "max_prep_time_min": max_prep_time_min,
            "items_x_prep": items_x_prep,
            "queue_x_items": queue_x_items,
            "hour_of_day": hour_of_day,
            "day_of_week": day_of_week,
            "is_weekend": is_weekend,
            "is_rush_hour": is_rush_hour,
        }])

        prediction = self.model.predict(features)[0]
        return max(3, round(prediction))
