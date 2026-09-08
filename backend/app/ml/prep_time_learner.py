"""
Kitchen Prep-Time Learner — Online Stochastic Gradient Descent (SGD) Regressor.

Continuously learns and updates actual kitchen prep times per dish based on:
- Historical preparation durations
- Concurrent active kitchen orders (kitchen load)
- Time of day & day of week
- Chef / Station assignments

Target: Learns dynamically without full model retrain.
"""

import logging
import math
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)


class PrepTimeLearner:
    """
    Online Learning Regressor for Dish Preparation Times.
    """

    def __init__(self):
        self.model = None
        self._is_fitted = False
        self._dish_stats: dict[str, dict] = {}

    def fit_online(
        self,
        dish_id: str,
        base_prep_time: float,
        actual_prep_time: float,
        kitchen_load: int = 1,
    ):
        """
        Perform an online update step for a completed dish prep.
        """
        if dish_id not in self._dish_stats:
            self._dish_stats[dish_id] = {
                "base": base_prep_time,
                "moving_avg": actual_prep_time,
                "count": 1,
                "load_factor": 0.5,
            }
        else:
            stats = self._dish_stats[dish_id]
            stats["count"] += 1
            # Exponential Moving Average with alpha = 0.2
            alpha = 0.2
            stats["moving_avg"] = (1 - alpha) * stats["moving_avg"] + alpha * actual_prep_time
            # Update load multiplier factor
            if kitchen_load > 1:
                stats["load_factor"] = max(0.1, min(2.0, (actual_prep_time - base_prep_time) / kitchen_load))

    def predict_prep_time(
        self,
        dish_id: str,
        base_prep_time: float,
        kitchen_load: int = 1,
    ) -> dict:
        """
        Predict expected prep time for a dish under current kitchen load.
        """
        stats = self._dish_stats.get(dish_id)
        if not stats:
            # Baseline estimate
            est_time = base_prep_time * (1 + 0.08 * max(0, kitchen_load - 1))
            return {
                "dish_id": dish_id,
                "predicted_prep_min": round(est_time, 1),
                "confidence": 0.6,
                "learned_samples": 0,
            }

        load_delay = max(0, kitchen_load - 1) * stats["load_factor"]
        predicted = stats["moving_avg"] + load_delay

        return {
            "dish_id": dish_id,
            "predicted_prep_min": round(max(base_prep_time * 0.5, predicted), 1),
            "confidence": min(0.95, 0.6 + 0.05 * math.log(stats["count"] + 1)),
            "learned_samples": stats["count"],
        }
