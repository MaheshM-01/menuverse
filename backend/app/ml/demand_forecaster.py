"""
Demand Forecaster — Holt-Winters Exponential Smoothing.

Predicts daily/weekly demand for each dish to optimize:
- Ingredient ordering (buy just enough)
- Staff scheduling (busy days need more staff)
- Waste reduction (don't over-prep)

Algorithm: Holt-Winters Triple Exponential Smoothing
Target: MAPE < 15%
"""

import logging
from datetime import datetime, timedelta
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)


class DemandForecaster:
    """
    Holt-Winters demand forecaster for restaurant dish demand.
    
    Uses triple exponential smoothing to capture:
    - Level (baseline demand)
    - Trend (growing/declining popularity)
    - Seasonality (weekly patterns: busy weekends, slow Tuesdays)
    """

    def __init__(self, seasonal_period: int = 7):
        self.seasonal_period = seasonal_period
        self.alpha = 0.3   # Level smoothing
        self.beta = 0.1    # Trend smoothing
        self.gamma = 0.3   # Seasonal smoothing
        self._models: dict[str, dict] = {}

    def fit(self, dish_id: str, daily_sales: list[float]) -> dict:
        """
        Fit Holt-Winters model on historical daily sales.
        
        Args:
            dish_id: Unique dish identifier
            daily_sales: List of daily sales counts (min 2 * seasonal_period)
        """
        n = len(daily_sales)
        if n < self.seasonal_period * 2:
            # Not enough data — use simple moving average
            avg = np.mean(daily_sales) if daily_sales else 0
            self._models[dish_id] = {
                "method": "simple_avg",
                "avg": float(avg),
                "n_days": n,
            }
            return self._models[dish_id]

        data = np.array(daily_sales, dtype=float)

        # Initialize components
        level = np.mean(data[:self.seasonal_period])
        trend = (
            np.mean(data[self.seasonal_period:2*self.seasonal_period])
            - np.mean(data[:self.seasonal_period])
        ) / self.seasonal_period

        seasonal = np.zeros(self.seasonal_period)
        for i in range(self.seasonal_period):
            vals = data[i::self.seasonal_period]
            seasonal[i] = np.mean(vals) - level if len(vals) > 0 else 0

        # Fit model
        levels = [level]
        trends = [trend]
        seasonals = list(seasonal)

        for t in range(n):
            s_idx = t % self.seasonal_period
            if t >= self.seasonal_period:
                new_level = self.alpha * (data[t] - seasonals[s_idx]) + (1 - self.alpha) * (level + trend)
                new_trend = self.beta * (new_level - level) + (1 - self.beta) * trend
                seasonals[s_idx] = self.gamma * (data[t] - new_level) + (1 - self.gamma) * seasonals[s_idx]
                level = new_level
                trend = new_trend

            levels.append(level)
            trends.append(trend)

        self._models[dish_id] = {
            "method": "holt_winters",
            "level": float(level),
            "trend": float(trend),
            "seasonal": [float(s) for s in seasonals],
            "n_days": n,
        }
        return self._models[dish_id]

    def predict(self, dish_id: str, days_ahead: int = 7) -> list[dict]:
        """
        Predict demand for next N days.
        
        Returns list of {day, predicted_demand, confidence_lower, confidence_upper}
        """
        model = self._models.get(dish_id)
        if not model:
            return [{"day": i + 1, "predicted_demand": 0, "confidence_lower": 0, "confidence_upper": 0} for i in range(days_ahead)]

        predictions = []
        if model["method"] == "simple_avg":
            avg = model["avg"]
            for i in range(days_ahead):
                predictions.append({
                    "day": i + 1,
                    "predicted_demand": round(max(0, avg), 1),
                    "confidence_lower": round(max(0, avg * 0.7), 1),
                    "confidence_upper": round(avg * 1.3, 1),
                })
        else:
            level = model["level"]
            trend = model["trend"]
            seasonal = model["seasonal"]
            n = model["n_days"]

            for h in range(1, days_ahead + 1):
                s_idx = (n + h - 1) % self.seasonal_period
                forecast = level + h * trend + seasonal[s_idx]
                forecast = max(0, forecast)

                # Confidence interval widens with horizon
                margin = forecast * (0.1 + 0.05 * h)
                predictions.append({
                    "day": h,
                    "predicted_demand": round(forecast, 1),
                    "confidence_lower": round(max(0, forecast - margin), 1),
                    "confidence_upper": round(forecast + margin, 1),
                })

        return predictions

    def get_peak_days(self, dish_id: str) -> list[int]:
        """Get the top 3 peak demand days (0=Mon ... 6=Sun)."""
        model = self._models.get(dish_id)
        if not model or model["method"] != "holt_winters":
            return [4, 5, 6]  # Default: Fri, Sat, Sun

        seasonal = model["seasonal"]
        indexed = list(enumerate(seasonal))
        indexed.sort(key=lambda x: x[1], reverse=True)
        return [idx for idx, _ in indexed[:3]]
